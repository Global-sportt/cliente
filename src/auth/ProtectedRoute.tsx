import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { Alert } from '../components/Alert';
import { FullPageLoader } from '../components/FullPageLoader';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import { useAuth } from './AuthProvider';
import type { PermissionCode } from './permissions';
import { useAccess } from './useAccess';

/** Sesión obligatoria. Las rutas públicas viven fuera de este layout. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <FullPageLoader label="Cargando tu sesión…" />;
  }

  if (status === 'anonymous') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return <Outlet />;
}

/**
 * Guardián por clave de permiso. La ruta declara la misma clave que exige la
 * API (`booking:manage`, `report:read`, …); nunca se compara el nombre del rol.
 */
export function PermissionRoute({
  permission,
}: {
  permission: PermissionCode;
}) {
  const { status } = useAuth();
  const { establishmentId } = useParams();
  const access = useAccess(establishmentId);
  const location = useLocation();

  if (status === 'loading') {
    return <FullPageLoader label="Cargando tu sesión…" />;
  }

  if (status === 'anonymous') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (access.isLoading) {
    return <FullPageLoader label="Comprobando tu acceso…" />;
  }

  if (access.error) {
    return (
      <main className="app-main">
        <Alert error={access.error} />
        <div className="inline-actions">
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={() => void access.refetch()}
          >
            Reintentar
          </button>
        </div>
      </main>
    );
  }

  if (!access.can(permission)) {
    return <AccessDeniedPage permission={permission} />;
  }

  return <Outlet />;
}
