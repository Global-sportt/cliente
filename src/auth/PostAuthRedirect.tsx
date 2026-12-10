import { Navigate, useLocation } from 'react-router-dom';
import { MembershipsLoadError } from '../components/MembershipsLoadError';
import { FullPageLoader } from '../components/FullPageLoader';
import { useMasterAccess } from '../dashboard/useMasterAccess';
import { managedEstablishments, resolveLoginRedirect } from './managedEstablishments';
import { routesPreviewOpen } from './routePreview';
import { useMemberships } from './useMemberships';

/** Redirige a onboarding de sede o al panel según las membresías del usuario. */
export function PostAuthRedirect() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  if (from === '/cuenta') {
    return <Navigate to={from} replace />;
  }
  if (routesPreviewOpen()) {
    return <Navigate to="/panel" replace />;
  }

  return <MembershipRedirect from={from} />;
}

function MembershipRedirect({ from }: { from?: string }) {
  const { memberships, isLoading, error, refetch } = useMemberships();
  const checkMaster = Boolean(
    from && /^\/panel(?:[/?#]|$)/.test(from) &&
    !isLoading && !error && managedEstablishments(memberships).length === 0,
  );
  const master = useMasterAccess(checkMaster);

  if (isLoading || (checkMaster && master.checking)) {
    return <FullPageLoader label="Preparando tu espacio…" />;
  }

  if (error) {
    return <MembershipsLoadError onRetry={() => void refetch()} />;
  }

  if (from && checkMaster && master.isMaster) {
    return <Navigate to={from} replace />;
  }
  return <Navigate to={resolveLoginRedirect(memberships, from)} replace />;
}
