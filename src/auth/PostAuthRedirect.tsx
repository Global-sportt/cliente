import { Navigate, useLocation } from 'react-router-dom';
import { MembershipsLoadError } from '../components/MembershipsLoadError';
import { FullPageLoader } from '../components/FullPageLoader';
import { useMasterAccess } from '../dashboard/useMasterAccess';
import { isAccountPath, isPanelPath, isPublicReturnPath, isTenantPanelPath, managedEstablishments, resolveLoginRedirect } from './managedEstablishments';
import { routesPreviewOpen } from './routePreview';
import { safeInternalPath } from './safeRedirect';
import { useMemberships } from './useMemberships';

/**
 * Redirige a onboarding de sede o al panel según las membresías del usuario.
 *
 * `from` llega de la URL (`?from=` del callback de Google) o del estado de
 * navegación: se valida su origen efectivo antes de navegar, así que una ruta
 * que se resuelve contra otro host no se sigue.
 */
export function PostAuthRedirect({ from: fromProp }: { from?: string } = {}) {
  const location = useLocation();
  const from = safeInternalPath(
    fromProp ?? (location.state as { from?: string } | null)?.from,
  );

  if (from && (isAccountPath(from) || isPublicReturnPath(from))) {
    return <Navigate to={from} replace />;
  }
  if (routesPreviewOpen()) {
    return <Navigate to="/panel" replace />;
  }
  if (from && isTenantPanelPath(from)) {
    return <Navigate to={from} replace />;
  }

  return <MembershipRedirect from={from} />;
}

function MembershipRedirect({ from }: { from?: string }) {
  const { memberships, isLoading, error, refetch } = useMemberships();
  const checkMaster = isPanelPath(from) && !isLoading && managedEstablishments(memberships).length === 0;
  const master = useMasterAccess(checkMaster);

  if (isLoading || (checkMaster && master.checking)) {
    return <FullPageLoader label="Preparando tu espacio…" />;
  }

  if (from && checkMaster && master.isMaster) {
    return <Navigate to={from} replace />;
  }
  if (checkMaster && master.error && !master.denied) {
    return (
      <MembershipsLoadError
        title="No pudimos comprobar tu acceso al panel"
        description="Comprueba tu conexión e intenta de nuevo."
        onRetry={() => {
          if (error) void refetch();
          void master.refetch();
        }}
      />
    );
  }
  if (error) {
    return <MembershipsLoadError onRetry={() => void refetch()} />;
  }
  return <Navigate to={resolveLoginRedirect(memberships, from)} replace />;
}
