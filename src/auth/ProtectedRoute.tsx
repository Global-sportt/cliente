import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { Alert } from '../components/Alert';
import { FullPageLoader } from '../components/FullPageLoader';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import { useAuth } from './AuthProvider';
import { authzGuardEnabled } from './guardMode';
import type { PermissionScopeRequirement } from './permissionScope';
import { usePermissions } from './usePermissions';
import { routesPreviewOpen } from './routePreview';

/** Sesión obligatoria. Las rutas públicas viven fuera de este layout. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (routesPreviewOpen()) {
    return <Outlet />;
  }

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
 * Guardián por clave de permiso y alcance. La ruta declara la misma clave que
 * exige la API (`establishment:read`, `space:read`, `report:read`, …); nunca se
 * compara un grupo, un slug ni un rol.
 *
 * Con `VITE_AUTHZ_GUARD=off` (por defecto) solo exige sesión: el portal se
 * desarrolla con el fixture porque `/auth/me/permissions` aún no está en
 * `develop`. Con `strict` aplica la instantánea que devuelve la API.
 */
export function PermissionRoute({
  permission,
  scope = 'tenant',
}: {
  permission: string;
  scope?: PermissionScopeRequirement;
}) {
  const { status } = useAuth();
  const { establishmentId } = useParams();
  const permissions = usePermissions(establishmentId);
  const location = useLocation();

  if (routesPreviewOpen()) {
    return <Outlet />;
  }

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

  if (!authzGuardEnabled) {
    return <Outlet />;
  }

  if (permissions.isLoading) {
    return <FullPageLoader label="Comprobando tu acceso…" />;
  }

  if (permissions.error) {
    if (
      permissions.error instanceof ApiError &&
      permissions.error.status === 401
    ) {
      return (
        <Navigate
          to="/login"
          replace
          state={{ from: `${location.pathname}${location.search}` }}
        />
      );
    }

    return (
      <main className="app-main">
        <Alert error={permissions.error} />
        <div className="inline-actions">
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={() => void permissions.refetch()}
          >
            Reintentar
          </button>
        </div>
      </main>
    );
  }

  const membershipBlocked =
    (permissions.membershipStatus === 'invited' ||
      permissions.membershipStatus === 'suspended' ||
      permissions.membershipStatus === 'removed') &&
    permissions.permissions[permission] !== 'platform';

  if (
    membershipBlocked ||
    !permissions.requirePermission(permission, { scope })
  ) {
    return (
      <AccessDeniedPage
        permission={permission}
        scope={scope}
        membershipStatus={permissions.membershipStatus}
      />
    );
  }

  return <Outlet />;
}
