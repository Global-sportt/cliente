import { Navigate } from 'react-router-dom';
import { FullPageLoader } from '../components/FullPageLoader';
import { postLoginPath } from './managedEstablishments';
import { routesPreviewOpen } from './routePreview';
import { useMemberships } from './useMemberships';

/** Redirige a onboarding de sede o al panel según las membresías del usuario. */
export function PostAuthRedirect() {
  const { memberships, isLoading, error } = useMemberships();

  if (routesPreviewOpen()) {
    return <Navigate to="/panel" replace />;
  }

  if (isLoading) {
    return <FullPageLoader label="Preparando tu espacio…" />;
  }

  if (error) {
    return <Navigate to="/" replace />;
  }

  return <Navigate to={postLoginPath(memberships)} replace />;
}