import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { fetchMyEstablishments } from '../api/establishments';
import { resolveLoginRedirect } from '../auth/managedEstablishments';
import { PostAuthRedirect } from '../auth/PostAuthRedirect';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/Alert';
import { AuthLayout } from '../components/AuthLayout';
import { Field } from '../components/Field';
import { FullPageLoader } from '../components/FullPageLoader';
import { GoogleButton } from '../components/GoogleButton';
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
  const navigate = useNavigate();
  const location = useLocation();
  const [problem, setProblem] = useState<unknown>(null);
  const [showPassword, setShowPassword] = useState(false);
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
      const from = (location.state as { from?: string } | null)?.from;
      const memberships = await fetchMyEstablishments();
      navigate(resolveLoginRedirect(memberships, from), { replace: true });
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
        <Field
          label="Contraseña"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="Contraseña"
          hideLabel
          leading={<LockIcon />}
          trailing={
            <button
              type="button"
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          }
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
      <GoogleButton />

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

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M2.8 12S6.2 6.8 12 6.8 21.2 12 21.2 12 17.8 17.2 12 17.2 2.8 12 2.8 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M4 5.5 19 18.5M9.2 9.4A3.2 3.2 0 0 0 12 15.2c.7 0 1.3-.2 1.8-.6M6.2 7.6C4.4 8.8 3 10.6 2.8 12c0 0 3.4 5.2 9.2 5.2 1.4 0 2.7-.3 3.8-.8M10.2 6.9c.6-.1 1.2-.1 1.8-.1 5.8 0 9.2 5.2 9.2 5.2a16 16 0 0 1-2.4 2.8"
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
