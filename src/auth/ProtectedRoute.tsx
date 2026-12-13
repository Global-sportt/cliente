import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import type { CapabilityCode } from '../api/capabilities';
import { Alert } from '../components/Alert';
import { FullPageLoader } from '../components/FullPageLoader';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import { useAuth } from './AuthProvider';
import { SessionRestoreError } from './SessionRestoreError';
import { authzGuardEnabled } from './guardMode';
import type { PermissionScopeRequirement } from './permissionScope';
import { useCapabilities } from './useCapabilities';
import { usePermissions } from './usePermissions';
import { routesPreviewOpen } from './routePreview';

/** Sesión obligatoria. Las rutas públicas viven fuera de este layout. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'restore-error') return <SessionRestoreError />;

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
 * Guardián por clave de permiso y, si aplica, capacidad de plan. La ruta
 * declara las mismas claves que exige la API (`establishment:read`,
 * `space:read`, `report:read`, `noticias.crear`, …); nunca se compara un
 * grupo, un slug, un rol ni un nombre de plan.
 *
 * En desarrollo el guard está apagado salvo `VITE_AUTHZ_GUARD=strict`; en una
 * compilación de producción es estricto por defecto. Cuando la clave o la
 * capacidad faltan se muestra la denegación y los `children` no se montan.
 */
export function PermissionRoute({
  permission,
  scope = 'tenant',
  capability,
  children,
}: {
  permission: string;
  scope?: PermissionScopeRequirement;
  capability?: CapabilityCode;
  children?: ReactNode;
}) {
  const { status } = useAuth();
  const { establishmentId } = useParams();
  const permissions = usePermissions(establishmentId);
  const capabilities = useCapabilities(establishmentId, Boolean(capability));
  const location = useLocation();

  if (status === 'restore-error') return <SessionRestoreError />;

  if (routesPreviewOpen()) {
    return children ? <>{children}</> : <Outlet />;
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
    return children ? <>{children}</> : <Outlet />;
  }

  const capabilityLoading = Boolean(capability) && capabilities.isLoading;
  if (permissions.isLoading || capabilityLoading) {
    return <FullPageLoader label="Comprobando tu acceso…" />;
  }

  const error = permissions.error ?? (capability ? capabilities.error : null);
  if (error) {
    return (
      <main className="app-main">
        <Alert error={error} />
        <div className="inline-actions">
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={() => {
              void permissions.refetch();
              if (capability) void capabilities.refetch();
            }}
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

  const missingPermission = !permissions.requirePermission(permission, {
    scope,
  });
  const missingCapability = Boolean(capability) && !capabilities.hasCapability(capability!);

  if (membershipBlocked || missingPermission || missingCapability) {
    return (
      <AccessDeniedPage
        permission={permission}
        capability={missingCapability ? capability : undefined}
        scope={scope}
        membershipStatus={permissions.membershipStatus}
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
}
