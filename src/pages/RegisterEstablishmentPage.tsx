import { useEffect, useState, useSyncExternalStore } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { createMyEstablishment, establishmentKeys } from '../api/establishments';
import { ApiError } from '../api/client';
import { registerEstablishmentSkipRedirect } from '../auth/managedEstablishments';
import { SessionRestoreError } from '../auth/SessionRestoreError';
import { routesPreviewOpen } from '../auth/routePreview';
import { useAuth } from '../auth/AuthProvider';
import { useMemberships } from '../auth/useMemberships';
import { Alert } from '../components/Alert';
import { Field } from '../components/Field';
import { FullPageLoader } from '../components/FullPageLoader';
import { MembershipsLoadError } from '../components/MembershipsLoadError';
import { RegisterUserLayout } from '../components/RegisterUserLayout';
import { EstablishmentSuccess } from '../components/OnboardingSuccess';
import { requiredMark, SelectField } from '../components/SelectField';
import {
  ESTABLISHMENT_SPORT_LABELS,
  ESTABLISHMENT_SPORT_VALUES,
} from '../lib/establishmentSport';
import {
  createEstablishmentSchema,
  type CreateEstablishmentValues,
} from '../lib/schemas';
import { slugifyEstablishmentName } from '../lib/slugify';

type AddVenueLocationState = {
  fromAddVenue?: boolean;
};

type SubmissionOutcome =
  | { state: 'confirmed'; name: string }
  | { state: 'failed'; error: Error };

type Submission =
  | { state: 'sending' | 'retryable'; values: CreateEstablishmentValues }
  | SubmissionOutcome;

// Keep unconfirmed request bodies in memory because they contain a transfer reference.
const submissions = new Map<string, Submission>();
const submissionListeners = new Set<() => void>();

function subscribeToSubmissions(listener: () => void) {
  submissionListeners.add(listener);
  return () => { submissionListeners.delete(listener); };
}

function updateSubmission(userId: string, submission?: Submission) {
  if (submission) submissions.set(userId, submission);
  else submissions.delete(userId);
  submissionListeners.forEach((listener) => listener());
}

export function RegisterEstablishmentPage() {
  const { user } = useAuth();
  return <RegisterEstablishmentForm key={user?.id} />;
}

function RegisterEstablishmentForm() {
  const { status, user } = useAuth();
  const location = useLocation();
  const {
    memberships,
    isLoading: membershipsLoading,
    error: membershipsError,
    refetch: refetchMemberships,
  } = useMemberships();
  const fromAddVenue = (location.state as AddVenueLocationState | null)?.fromAddVenue;
  const queryClient = useQueryClient();
  const userId = user?.id;
  const submission = useSyncExternalStore(
    subscribeToSubmissions,
    () => userId ? submissions.get(userId) : undefined,
  );
  const pendingValues = submission?.state === 'sending' || submission?.state === 'retryable'
    ? submission.values
    : undefined;
  const [slugTouched, setSlugTouched] = useState(Boolean(pendingValues));
  const [lastOutcome, setLastOutcome] = useState<SubmissionOutcome>();
  const currentOutcome = submission?.state === 'confirmed' || submission?.state === 'failed'
    ? submission
    : undefined;
  const outcome = currentOutcome ?? lastOutcome;
  const createdName = outcome?.state === 'confirmed' ? outcome.name : null;
  const unconfirmedSubmission = submission?.state === 'retryable';

  useEffect(() => {
    if (!userId || !currentOutcome || submissions.get(userId) !== currentOutcome) return;
    if (lastOutcome !== currentOutcome) {
      setLastOutcome(currentOutcome);
      return;
    }
    updateSubmission(userId);
  }, [userId, currentOutcome, lastOutcome]);

  const {
    register,
    handleSubmit,
    getValues,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateEstablishmentValues>({
    resolver: zodResolver(createEstablishmentSchema),
    defaultValues: pendingValues ?? {
      name: '',
      slug: '',
      address: '',
      city: '',
      contactEmail: '',
      contactPhone: '',
      sport: 'futbol',
      transferKey: '',
      timezone: 'America/Bogota',
      currency: 'COP',
    },
  });

  const nameValue = watch('name');
  const sending = isSubmitting || submission?.state === 'sending';
  const fieldsLocked = sending || unconfirmedSubmission;

  useEffect(() => {
    if (slugTouched || fieldsLocked) return;
    setValue('slug', slugifyEstablishmentName(nameValue || ''), {
      shouldValidate: Boolean(nameValue?.trim()),
    });
  }, [nameValue, slugTouched, fieldsLocked, setValue]);

  useEffect(() => {
    if (!user?.email || getValues('contactEmail')) return;
    setValue('contactEmail', user.email, { shouldValidate: false });
  }, [user?.email, getValues, setValue]);

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'restore-error') return <SessionRestoreError />;

  if (
    status === 'authenticated' &&
    !createdName &&
    !pendingValues &&
    !fromAddVenue &&
    !routesPreviewOpen()
  ) {
    if (membershipsLoading) {
      return <FullPageLoader label="Cargando tus sedes…" />;
    }
    const skipTo = registerEstablishmentSkipRedirect(memberships);
    if (skipTo) {
      return <Navigate to={skipTo} replace />;
    }
    if (membershipsError) {
      return <MembershipsLoadError onRetry={() => void refetchMemberships()} />;
    }
  }

  if (status === 'authenticated' && createdName) {
    return <EstablishmentSuccess name={createdName} />;
  }

  if (status === 'anonymous') {
    return (
      <RegisterUserLayout
        title="Crea tu establecimiento"
        subtitle="Registra la sede que administrarás en Global Sport"
      >
        <div className="register-user-gate">
          <p>
            Para crear tu establecimiento necesitas una cuenta activa. Si acabas de registrarte,
            verifica tu correo e inicia sesión.
          </p>
          <Link
            className="button button-primary register-user-submit"
            to="/login"
            state={{ from: '/registro/establecimiento' }}
          >
            Iniciar sesión
          </Link>
          <p className="register-user-footer">
            <Link className="text-link" to="/registro">
              Crear usuario
            </Link>
          </p>
        </div>
      </RegisterUserLayout>
    );
  }

  if (status === 'authenticated' && !user) {
    return <Navigate to="/login" replace state={{ from: '/registro/establecimiento' }} />;
  }

  const onSubmit = handleSubmit(async (formValues) => {
    if (!userId) return;
    const previous = submissions.get(userId);
    if (previous?.state === 'sending' || previous?.state === 'confirmed') return;

    setLastOutcome(undefined);
    const values = previous?.state === 'retryable' ? previous.values : formValues;
    const attempt: Submission = { state: 'sending', values };
    updateSubmission(userId, attempt);
    const finish = (result: Submission) => {
      if (submissions.get(userId) === attempt) {
        updateSubmission(userId, result);
      }
    };
    const currency = values.currency?.trim();
    const timezone = values.timezone?.trim();
    try {
      const created = await createMyEstablishment({
        name: values.name,
        slug: values.slug,
        address: values.address,
        city: values.city,
        contactEmail: values.contactEmail,
        contactPhone: values.contactPhone,
        sport: values.sport,
        transferKey: values.transferKey,
        ...(timezone ? { timezone } : {}),
        ...(currency ? { currency: currency.toUpperCase() } : {}),
      });
      finish({ state: 'confirmed', name: created.name });
      void queryClient.invalidateQueries({ queryKey: establishmentKeys.mine });
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 0 || error.status >= 500 || error.code === 'SESSION_CHANGED')
      ) {
        finish({ state: 'retryable', values });
        return;
      }
      finish({
        state: 'failed',
        error: error instanceof ApiError
          ? error
          : new Error('No pudimos crear el establecimiento. Intenta de nuevo.'),
      });
    }
  });

  return (
    <RegisterUserLayout
      title="Crea tu establecimiento"
      subtitle="Registra la sede que administrarás en Global Sport"
    >
      <Alert error={outcome?.state === 'failed' ? outcome.error : (unconfirmedSubmission
        ? new Error('No recibimos la confirmación. Reintenta con los mismos datos para recuperar el resultado.')
        : null)} />

      <form className="register-user-form" onSubmit={onSubmit} noValidate>
        <Field
          label={
            <>
              Nombre del establecimiento
              {requiredMark()}
            </>
          }
          type="text"
          placeholder="Ej. Cancha Norte"
          required
          readOnly={fieldsLocked}
          error={errors.name?.message}
          {...register('name')}
        />

        <Field
          label={
            <>
              Identificador en la URL (slug)
              {requiredMark()}
            </>
          }
          type="text"
          autoComplete="off"
          placeholder="cancha-norte"
          required
          readOnly={fieldsLocked}
          hint="Solo minúsculas, números y guiones."
          error={errors.slug?.message}
          {...register('slug', {
            onChange: () => setSlugTouched(true),
          })}
        />

        <Field
          label={
            <>
              Dirección
              {requiredMark()}
            </>
          }
          type="text"
          autoComplete="street-address"
          required
          readOnly={fieldsLocked}
          placeholder="Calle, número, barrio"
          error={errors.address?.message}
          {...register('address')}
        />

        <div className="form-grid register-user-grid">
          <Field
            label={
              <>
                Ciudad
                {requiredMark()}
              </>
            }
            type="text"
            autoComplete="address-level2"
            required
            readOnly={fieldsLocked}
            placeholder="Ej. Bogotá"
            error={errors.city?.message}
            {...register('city')}
          />
          <SelectField
            label={
              <>
                Deporte principal
                {requiredMark()}
              </>
            }
            error={errors.sport?.message}
            required
            disabled={fieldsLocked}
            {...register('sport')}
          >
            {ESTABLISHMENT_SPORT_VALUES.map((value) => (
              <option key={value} value={value}>
                {ESTABLISHMENT_SPORT_LABELS[value]}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="form-grid register-user-grid">
          <Field
            label={
              <>
                Correo de contacto
                {requiredMark()}
              </>
            }
            type="email"
            autoComplete="email"
            required
            readOnly={fieldsLocked}
            placeholder="contacto@sede.com"
            error={errors.contactEmail?.message}
            {...register('contactEmail')}
          />
          <Field
            label={
              <>
                Teléfono de contacto
                {requiredMark()}
              </>
            }
            type="tel"
            autoComplete="tel"
            required
            readOnly={fieldsLocked}
            placeholder="+57 601 555 0101"
            error={errors.contactPhone?.message}
            {...register('contactPhone')}
          />
        </div>

        <Field
          label={
            <>
              Llave de transferencias
              {requiredMark()}
            </>
          }
          type="text"
          autoComplete="off"
          placeholder="Dato bancario o referencia (4 a 120 caracteres)"
          required
          readOnly={fieldsLocked}
          error={errors.transferKey?.message}
          {...register('transferKey')}
        />

        <div className="form-grid register-user-grid">
          <Field
            label="Zona horaria"
            type="text"
            placeholder="America/Bogota"
            readOnly={fieldsLocked}
            error={errors.timezone?.message}
            {...register('timezone')}
          />
          <Field
            label="Moneda"
            type="text"
            placeholder="COP"
            maxLength={3}
            readOnly={fieldsLocked}
            error={errors.currency?.message}
            {...register('currency')}
          />
        </div>

        <div className="register-user-callout" role="note">
          <InfoIcon />
          <p>
            Crearemos una cancha principal según el deporte elegido. Podrás añadir más espacios
            desde el panel.
          </p>
        </div>

        <button
          className="button button-primary register-user-submit"
          type="submit"
          disabled={sending}
        >
          {sending ? 'Enviando…' : unconfirmedSubmission ? 'Reintentar el registro' : 'Crear establecimiento'}
        </button>

        {!sending && (
          <p className="register-user-footer">
            <Link className="text-link" to={fromAddVenue ? '/panel' : '/cuenta'}>
              {unconfirmedSubmission ? 'Salir del formulario' : 'Cancelar'}
            </Link>
          </p>
        )}
      </form>
    </RegisterUserLayout>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 10v6M12 8h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
