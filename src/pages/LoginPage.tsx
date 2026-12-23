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
import { ProviderDivider } from '../components/ProviderDivider';
import { ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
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
      <GoogleButton returnTo={from} />

      <p className="auth-switch">
        ¿Aún no tienes usuario?{' '}
        <Link to="/registro">Crear usuario</Link>
      </p>
    </AuthLayout>
  );
}

function UserIcon() {
  return <User size={18} strokeWidth={1.8} aria-hidden="true" />;
}

function LockIcon() {
  return <Lock size={18} strokeWidth={1.8} aria-hidden="true" />;
}

function EyeIcon() {
  return <Eye size={18} strokeWidth={1.8} aria-hidden="true" />;
}

function EyeOffIcon() {
  return <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />;
}

function ArrowIcon() {
  return <ArrowRight size={18} strokeWidth={1.8} aria-hidden="true" />;
}
