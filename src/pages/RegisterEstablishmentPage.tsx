import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

type Submission =
  | { state: 'pending'; values: CreateEstablishmentValues }
  | { state: 'confirmed'; name: string };

// Keep unconfirmed request bodies in memory because they contain a transfer reference.
const submissions = new Map<string, Submission>();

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
  const mounted = useRef(false);
  const [problem, setProblem] = useState<unknown>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [restoredSubmission] = useState(() => user ? submissions.get(user.id) : undefined);
  const [createdName, setCreatedName] = useState(
    () => restoredSubmission?.state === 'confirmed' ? restoredSubmission.name : null,
  );
  const [unconfirmedValues, setUnconfirmedValues] = useState(
    () => restoredSubmission?.state === 'pending' ? restoredSubmission.values : undefined,
  );
  const unconfirmedSubmission = unconfirmedValues !== undefined;

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (user && restoredSubmission?.state === 'confirmed' && submissions.get(user.id) === restoredSubmission) {
      submissions.delete(user.id);
    }
  }, [user, restoredSubmission]);

  const {
    register,
    handleSubmit,
    getValues,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateEstablishmentValues>({
    resolver: zodResolver(createEstablishmentSchema),
    defaultValues: unconfirmedValues ?? {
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

  useEffect(() => {
    if (slugTouched || unconfirmedSubmission) return;
    setValue('slug', slugifyEstablishmentName(nameValue || ''), {
      shouldValidate: Boolean(nameValue?.trim()),
    });
  }, [nameValue, slugTouched, unconfirmedSubmission, setValue]);

  useEffect(() => {
    if (!user?.email || getValues('contactEmail')) return;
    setValue('contactEmail', user.email, { shouldValidate: false });
  }, [user?.email, getValues, setValue]);

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'restore-error') return <SessionRestoreError />;

  if (
    status === 'authenticated' &&
    !createdName &&
    !unconfirmedSubmission &&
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
    if (!user) return;
    setProblem(null);
    const values = unconfirmedValues ?? formValues;
    const submission: Submission = { state: 'pending', values };
    submissions.set(user.id, submission);
    const forgetSubmission = () => {
      if (submissions.get(user.id) === submission) {
        submissions.delete(user.id);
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
      if (mounted.current) {
        forgetSubmission();
        setCreatedName(created.name);
      } else if (submissions.get(user.id) === submission) {
        submissions.set(user.id, { state: 'confirmed', name: created.name });
      }
      void queryClient.invalidateQueries({ queryKey: establishmentKeys.mine });
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 0 || error.status >= 500 || error.code === 'SESSION_CHANGED')
      ) {
        if (!mounted.current) return;
        setUnconfirmedValues(values);
        setSlugTouched(true);
        reset(values);
        setProblem(new Error('No recibimos la confirmación. Reintenta con los mismos datos para recuperar el resultado.'));
        return;
      }
      forgetSubmission();
      if (!mounted.current) return;
      setUnconfirmedValues(undefined);
      setProblem(
        error instanceof ApiError
          ? error
          : new Error('No pudimos crear el establecimiento. Intenta de nuevo.'),
      );
    }
  });

  return (
    <RegisterUserLayout
      title="Crea tu establecimiento"
      subtitle="Registra la sede que administrarás en Global Sport"
    >
      <Alert error={problem ?? (unconfirmedSubmission
        ? new Error('Hay un registro pendiente de confirmar. Reintenta con los mismos datos para recuperar el resultado.')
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
          readOnly={unconfirmedSubmission}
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
          readOnly={unconfirmedSubmission}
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
          readOnly={unconfirmedSubmission}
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
            readOnly={unconfirmedSubmission}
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
            disabled={unconfirmedSubmission}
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
            readOnly={unconfirmedSubmission}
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
            readOnly={unconfirmedSubmission}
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
          readOnly={unconfirmedSubmission}
          error={errors.transferKey?.message}
          {...register('transferKey')}
        />

        <div className="form-grid register-user-grid">
          <Field
            label="Zona horaria"
            type="text"
            placeholder="America/Bogota"
            readOnly={unconfirmedSubmission}
            error={errors.timezone?.message}
            {...register('timezone')}
          />
          <Field
            label="Moneda"
            type="text"
            placeholder="COP"
            maxLength={3}
            readOnly={unconfirmedSubmission}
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
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Enviando…' : unconfirmedSubmission ? 'Reintentar el registro' : 'Crear establecimiento'}
        </button>

        {!isSubmitting && (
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
