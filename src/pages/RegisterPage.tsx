import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ResidenceCityField } from '../components/ResidenceCityField';
import { fetchResidenceCities, register as apiRegister } from '../api/client';
import type { RegisterResult } from '../api/types';
import { PostAuthRedirect } from '../auth/PostAuthRedirect';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/Alert';
import { Field } from '../components/Field';
import { FullPageLoader } from '../components/FullPageLoader';
import { PasswordField } from '../components/PasswordField';
import { RegisterUserLayout } from '../components/RegisterUserLayout';
import { RegistrationSuccess } from '../components/OnboardingSuccess';
import { requiredMark, SelectField } from '../components/SelectField';
import { PROFILE_SEX_LABELS, PROFILE_SEX_VALUES } from '../lib/profileSex';
import { registerSchema, type RegisterValues } from '../lib/schemas';

export function RegisterPage() {
  const { status } = useAuth();
  const [problem, setProblem] = useState<unknown>(null);
  const [result, setResult] = useState<RegisterResult | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState('');

  const cities = useQuery({
    queryKey: ['residence-cities', 'CO'],
    queryFn: fetchResidenceCities,
    enabled: status === 'anonymous' || status === 'restore-error',
    staleTime: Infinity,
    retry: false,
  });

  const {
    register,
    control,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      nationalId: '',
      email: '',
      residenceAddress: '',
      residenceCountry: 'CO',
      residenceCityCode: '',
      birthDate: '',
      sex: 'masculino',
      password: '',
      confirmPassword: '',
    },
  });

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <PostAuthRedirect />;

  const onSubmit = handleSubmit(async (values) => {
    const city = cities.data?.find(item => item.code === values.residenceCityCode);
    if (!city) {
      setError('residenceCityCode', { message: 'Selecciona una ciudad de la lista.' });
      return;
    }
    setProblem(null);
    try {
      const response = await apiRegister({
        email: values.email,
        password: values.password,
        firstName: values.firstName,
        lastName: values.lastName,
        nationalId: values.nationalId,
        residenceAddress: values.residenceAddress,
        residenceCountry: values.residenceCountry,
        residenceCityCode: city.code,
        residenceCity: city.name,
        birthDate: values.birthDate,
        sex: values.sex,
      });
      setSubmittedEmail(values.email);
      setResult(response);
    } catch (error) {
      setProblem(error);
    }
  });

  if (result) {
    return (
      <RegistrationSuccess
        email={submittedEmail}
        message={result.message}
        verificationToken={result.dev?.verificationToken}
      />
    );
  }

  return (
    <RegisterUserLayout>
      <form className="register-user-form" onSubmit={onSubmit} noValidate>
        <div className="form-grid register-user-grid">
          <Field
            label={
              <>
                Nombres
                {requiredMark()}
              </>
            }
            type="text"
            autoComplete="given-name"
            placeholder="Ej. Camila"
            error={errors.firstName?.message}
            required
            aria-required={true}
            {...register('firstName')}
          />
          <Field
            label={
              <>
                Apellidos
                {requiredMark()}
              </>
            }
            type="text"
            autoComplete="family-name"
            placeholder="Ej. Ríos"
            error={errors.lastName?.message}
            required
            aria-required={true}
            {...register('lastName')}
          />
        </div>

        <Field
          label={
            <>
              Cédula
              {requiredMark()}
            </>
          }
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Solo números"
          leading={<IdIcon />}
          error={errors.nationalId?.message}
          required
          aria-required={true}
          {...register('nationalId')}
        />

        <Field
          label={
            <>
              Correo del usuario
              {requiredMark()}
            </>
          }
          type="email"
          autoComplete="email"
          placeholder="ejemplo@correo.com"
          leading={<MailIcon />}
          error={errors.email?.message}
          required
          aria-required={true}
          {...register('email')}
        />

        <div className="form-grid register-user-grid">
          <Field
            label={
              <>
                Fecha de nacimiento
                {requiredMark()}
              </>
            }
            type="date"
            autoComplete="bday"
            error={errors.birthDate?.message}
            required
            aria-required={true}
            {...register('birthDate')}
          />
          <SelectField
            label={
              <>
                Sexo
                {requiredMark()}
              </>
            }
            error={errors.sex?.message}
            required
            aria-required={true}
            {...register('sex')}
          >
            {PROFILE_SEX_VALUES.map((value) => (
              <option key={value} value={value}>
                {PROFILE_SEX_LABELS[value]}
              </option>
            ))}
          </SelectField>
        </div>

        <Field
          label={
            <>
              Dirección de residencia
              {requiredMark()}
            </>
          }
          type="text"
          autoComplete="street-address"
          placeholder="Calle, número, barrio"
          leading={<PinIcon />}
          error={errors.residenceAddress?.message}
          required
          aria-required={true}
          {...register('residenceAddress')}
        />

        <div className="form-grid register-user-grid register-residence-grid">
          <SelectField
            label={<>País de residencia{requiredMark()}</>}
            autoComplete="country"
            required
            error={errors.residenceCountry?.message}
            {...register('residenceCountry')}
          >
            <option value="CO">Colombia</option>
          </SelectField>
          <Controller
            name="residenceCityCode"
            control={control}
            render={({ field, fieldState }) => (
              <ResidenceCityField
                {...field}
                leading={<CityIcon />}
                cities={cities.data ?? []}
                loading={cities.isFetching}
                onRetry={cities.isError || cities.data?.length === 0 ? () => void cities.refetch() : undefined}
                error={fieldState.error?.message}
              />
            )}
          />
        </div>

        <div className="form-grid register-user-grid">
          <PasswordField
            label={
              <>
                Contraseña
                {requiredMark()}
              </>
            }
            autoComplete="new-password"
            placeholder="Mínimo 12 caracteres"
            leading={<LockIcon />}
            error={errors.password?.message}
            required
            aria-required={true}
            {...register('password')}
          />
          <PasswordField
            label={
              <>
                Confirmar contraseña
                {requiredMark()}
              </>
            }
            autoComplete="new-password"
            placeholder="Confirma tu contraseña"
            leading={<LockIcon />}
            error={errors.confirmPassword?.message}
            required
            aria-required={true}
            {...register('confirmPassword')}
          />
        </div>

        <div className="register-user-callout" role="note">
          <InfoIcon />
          <p>
            El nombre completo se mostrará en la plataforma. Enviaremos un correo
            para verificar la cuenta antes del primer ingreso.
          </p>
        </div>

        <Alert error={problem} />
        <button
          className="button button-primary register-user-submit"
          type="submit"
          disabled={isSubmitting}
        >
          <UserPlusIcon />
          {isSubmitting ? 'Creando usuario…' : 'Crear usuario'}
        </button>

        <p className="register-user-footer">
          <Link className="text-link" to="/login">
            Cancelar
          </Link>
        </p>
      </form>
    </RegisterUserLayout>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3.5" y="6" width="17" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="5.5" y="10.5" width="13" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8.5 10.5V8.2a3.5 3.5 0 0 1 7 0v2.3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function IdIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="10" cy="11" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6.5 16c.8-1.8 2-2.6 3.5-2.6s2.7.8 3.5 2.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M12 21s6.5-4.7 6.5-10a6.5 6.5 0 1 0-13 0c0 5.3 6.5 10 6.5 10Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="11" r="2" fill="currentColor" />
    </svg>
  );
}

function CityIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 20V9l8-4 8 4v11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 20v-5h6v5M9 11h1M14 11h1M9 14h1M14 14h1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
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

function UserPlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4.5 18c.8-2.3 2.5-3.5 4.5-3.5M16 11v6M13 14h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
