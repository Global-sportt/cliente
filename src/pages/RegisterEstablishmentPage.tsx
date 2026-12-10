import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { createMyEstablishment, establishmentKeys } from '../api/establishments';
import { ApiError } from '../api/client';
import { registerEstablishmentSkipRedirect } from '../auth/managedEstablishments';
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
  const [problem, setProblem] = useState<unknown>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [createdName, setCreatedName] = useState<string | null>(null);
  const [unconfirmedSlug, setUnconfirmedSlug] = useState<string | null>(null);
  const [checkingSubmission, setCheckingSubmission] = useState(false);
  const [retrySameSlug, setRetrySameSlug] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateEstablishmentValues>({
    resolver: zodResolver(createEstablishmentSchema),
    defaultValues: {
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
    if (slugTouched) return;
    setValue('slug', slugifyEstablishmentName(nameValue || ''), {
      shouldValidate: Boolean(nameValue?.trim()),
    });
  }, [nameValue, slugTouched, setValue]);

  useEffect(() => {
    if (!user?.email) return;
    setValue('contactEmail', user.email, { shouldValidate: false });
  }, [user?.email, setValue]);

  if (status === 'loading') return <FullPageLoader />;

  if (
    status === 'authenticated' &&
    !createdName &&
    !unconfirmedSlug &&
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

  if (unconfirmedSlug) {
    const checkSubmission = async () => {
      setCheckingSubmission(true);
      const result = await refetchMemberships();
      setCheckingSubmission(false);
      if (result.isError) {
        setProblem(new Error('No pudimos comprobar tus sedes. Intenta consultar de nuevo.'));
        return;
      }
      const venue = result.data?.find(({ slug, status, groups }) =>
        slug === unconfirmedSlug && status === 'active' && groups.includes('owner'),
      );
      if (venue) {
        setCreatedName(venue.name);
        return;
      }
      setUnconfirmedSlug(null);
      setSlugTouched(true);
      setValue('slug', unconfirmedSlug, { shouldValidate: true });
      setRetrySameSlug(true);
      setProblem(new Error(
        'La sede no aparece en tu cuenta. Puedes volver a intentar con el mismo identificador.',
      ));
    };

    return (
      <RegisterUserLayout
        title="Comprueba tu establecimiento"
        subtitle="Resultado del registro pendiente"
      >
        <p>No recibimos la confirmación. Consulta tus sedes antes de volver a enviar el formulario.</p>
        <Alert error={problem} />
        <button
          className="button button-primary register-user-submit"
          type="button"
          disabled={checkingSubmission}
          onClick={() => void checkSubmission()}
        >
          {checkingSubmission ? 'Consultando…' : 'Comprobar si la sede se creó'}
        </button>
        <p className="register-user-footer">
          <Link className="text-link" to="/cuenta">Ir a mi cuenta</Link>
        </p>
      </RegisterUserLayout>
    );
  }

  const onSubmit = handleSubmit(async (values) => {
    if (!user) return;
    setProblem(null);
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
      setCreatedName(created.name);
      void queryClient.invalidateQueries({ queryKey: establishmentKeys.mine });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
        setUnconfirmedSlug(values.slug);
        return;
      }
      setRetrySameSlug(false);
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
      <Alert error={problem} />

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
          readOnly={retrySameSlug}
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
          error={errors.transferKey?.message}
          {...register('transferKey')}
        />

        <div className="form-grid register-user-grid">
          <Field
            label="Zona horaria"
            type="text"
            placeholder="America/Bogota"
            error={errors.timezone?.message}
            {...register('timezone')}
          />
          <Field
            label="Moneda"
            type="text"
            placeholder="COP"
            maxLength={3}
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
          {isSubmitting ? 'Creando establecimiento…' : 'Crear establecimiento'}
        </button>

        <p className="register-user-footer">
          <Link className="text-link" to={fromAddVenue ? '/panel' : '/cuenta'}>
            Cancelar
          </Link>
        </p>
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
