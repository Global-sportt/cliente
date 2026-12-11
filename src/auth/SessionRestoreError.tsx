import { Link, useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from './AuthProvider';

export function SessionRestoreError() {
  const { retryRestore } = useAuth();
  const { pathname, search, hash } = useLocation();

  return (
    <AuthLayout>
      <div className="card-heading" role="alert">
        <h2>No pudimos restaurar tu sesión</h2>
        <p>Comprueba tu conexión e intenta de nuevo.</p>
      </div>
      <div className="stack">
        <button className="button button-primary" type="button" onClick={retryRestore}>
          Reintentar
        </button>
        <Link className="text-link" to="/login" state={{ from: `${pathname}${search}${hash}` }}>
          Iniciar sesión
        </Link>
      </div>
    </AuthLayout>
  );
}
