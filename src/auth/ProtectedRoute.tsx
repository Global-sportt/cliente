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
  platformPermission,
  establishmentId: explicitEstablishmentId,
  children,
}: {
  permission: string;
  scope?: PermissionScopeRequirement;
  capability?: CapabilityCode;
  /**
   * Permiso de plataforma que sustituye a la capacidad de la sede. Lo declara
   * la misma tabla del menú (`panelAccess`): una noticia general la publica el
   * Maestro sin depender del plan de una sede.
   */
  platformPermission?: string;
  /**
   * Sede contra la que se evalúan permiso y capacidad. En las rutas con
   * `:establishmentId` se omite y se toma del parámetro; las pantallas del panel
   * pasan la sede activa porque su URL no la lleva.
   */
  establishmentId?: string | null;
  children?: ReactNode;
}) {
  const { status } = useAuth();
  const params = useParams();
  const establishmentId = explicitEstablishmentId ?? params.establishmentId;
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

  // Un fallo al leer las capacidades no concede ni niega: el guard no inventa
  // una decisión de plan y la pantalla (con la API como autoridad) decide. Ese
  // es el modo compatible con una API que aún no publica el endpoint.
  const error = permissions.error;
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
  // Una capacidad no acreditada no abre la ruta: ni el plan la excluye (contexto
  // leído) ni el contrato no se pudo leer (404 sin publicar o 5xx transitorio).
  // Sin verificación no se montan los `children`; el error se recupera con
  // `Reintentar`. Una ruta sin `capability` no depende de esta lectura.
  const capabilityKnown = capabilities.context !== null;
  const capabilityUnverified = Boolean(capability) && capabilities.unverified;
  /**
   * Un permiso de plataforma sustituye a la capacidad de la sede: la pantalla
   * opera sobre la plataforma (noticia general), no sobre el plan de una sede.
   */
  const platformScoped =
    Boolean(platformPermission) &&
    permissions.requirePermission(platformPermission!, { scope: 'platform' });
  const missingCapability =
    Boolean(capability) &&
    !platformScoped &&
    (capabilityUnverified ||
      (capabilityKnown && !capabilities.hasCapability(capability!)));

  if (membershipBlocked || missingPermission || missingCapability) {
    return (
      <AccessDeniedPage
        permission={permission}
        capability={missingCapability ? capability : undefined}
        capabilityUnverified={capabilityUnverified}
        capabilityUnverifiedReason={
          capabilities.contractMissing ? 'not-published' : 'unavailable'
        }
        onRetry={
          capabilityUnverified && !capabilities.contractMissing
            ? () => void capabilities.refetch()
            : undefined
        }
        scope={scope}
        membershipStatus={permissions.membershipStatus}
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
}
