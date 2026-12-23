import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { ApiError } from '../api/client';
import { PostAuthRedirect } from '../auth/PostAuthRedirect';
import { useAuth } from '../auth/AuthProvider';
import { safeInternalPath } from '../auth/safeRedirect';
import { Alert } from '../components/Alert';
import { AuthLayout } from '../components/AuthLayout';
import { Field } from '../components/Field';
import { FullPageLoader } from '../components/FullPageLoader';
import { GoogleButton } from '../components/GoogleButton';
import { PasswordField } from '../components/PasswordField';
import { ProviderDivider } from '../components/ProviderDivider';
import { loginSchema, type LoginValues } from '../lib/schemas';

const REMEMBERED_EMAIL_KEY = 'globalsport.email';

function rememberedEmail(): string {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function LoginPage() {
  const { status, login } = useAuth();
  const location = useLocation();
  const from = safeInternalPath(
    (location.state as { from?: string } | null)?.from,
  );
  const [problem, setProblem] = useState<unknown>(null);
  const storedEmail = rememberedEmail();
  const [remember, setRemember] = useState(storedEmail.length > 0);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: storedEmail, password: '' },
  });

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <PostAuthRedirect />;

  const onSubmit = handleSubmit(async (values) => {
    setProblem(null);
    try {
      if (remember) localStorage.setItem(REMEMBERED_EMAIL_KEY, values.email);
      else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    } catch {
      /* el navegador puede bloquear el almacenamiento */
    }
    try {
      await login(values.email, values.password);
    } catch (error) {
      setProblem(
        error instanceof ApiError
          ? error
          : new Error('No pudimos iniciar sesión. Intenta de nuevo.'),
      );
    }
  });

  return (
    <AuthLayout>
      <div className="card-heading login-heading">
        <h2>Bienvenido a Global Sport</h2>
        <p>Tu espacio deportivo, en un solo lugar</p>
      </div>

      <Alert error={problem} />

      <form onSubmit={onSubmit} noValidate>
        <Field
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          placeholder="Correo electrónico"
          hideLabel
          leading={<UserIcon />}
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Contraseña"
          autoComplete="current-password"
          placeholder="Contraseña"
          hideLabel
          leading={<LockIcon />}
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="login-options">
          <label className="remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            Recordar mi sesión
          </label>
          <Link className="text-link" to="/recuperar">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>

        <button className="button button-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Entrando…' : 'Iniciar sesión'}
          {!isSubmitting && <ArrowIcon />}
        </button>
      </form>

      <ProviderDivider label="o" />
      <GoogleButton returnTo={from} />

      <p className="auth-switch">
        ¿Aún no tienes usuario?{' '}
        <Link to="/registro">Crear usuario</Link>
      </p>
    </AuthLayout>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.5 19.2c1.2-3 3.4-4.4 6.5-4.4s5.3 1.4 6.5 4.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect
        x="5.5"
        y="10.5"
        width="13"
        height="9"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M8.5 10.5V8.2a3.5 3.5 0 0 1 7 0v2.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
