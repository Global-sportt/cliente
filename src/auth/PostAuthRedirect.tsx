import { Navigate, useLocation } from 'react-router-dom';
import { MembershipsLoadError } from '../components/MembershipsLoadError';
import { FullPageLoader } from '../components/FullPageLoader';
import { resolveLoginRedirect } from './managedEstablishments';
import { routesPreviewOpen } from './routePreview';
import { useMemberships } from './useMemberships';

/** Redirige a onboarding de sede o al panel según las membresías del usuario. */
export function PostAuthRedirect() {
  const location = useLocation();
  const { memberships, isLoading, error, refetch } = useMemberships();

  if (routesPreviewOpen()) {
    return <Navigate to="/panel" replace />;
  }

  if (isLoading) {
    return <FullPageLoader label="Preparando tu espacio…" />;
  }

  if (error) {
    return (
      <MembershipsLoadError onRetry={() => void refetch()} />
    );
  }

  const from = (location.state as { from?: string } | null)?.from;
  return <Navigate to={resolveLoginRedirect(memberships, from)} replace />;
}