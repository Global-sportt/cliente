import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  CREATE_ESTABLISHMENT_PATH,
  needsEstablishmentOnboarding,
} from '../auth/managedEstablishments';
import { routesPreviewOpen } from '../auth/routePreview';
import { useMemberships } from '../auth/useMemberships';
import { FullPageLoader } from '../components/FullPageLoader';
import { MembershipsLoadError } from '../components/MembershipsLoadError';
import { PublicShell } from '../components/public/PublicShell';
import { HomePage } from './HomePage';
import { WelcomePage } from './public/WelcomePage';

/** Inicio público para visitantes; cuenta del jugador si hay sesión y sede. */
export function RootPage() {
  const { status } = useAuth();

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <AuthenticatedHome />;

  return (
    <PublicShell>
      <WelcomePage />
    </PublicShell>
  );
}

function AuthenticatedHome() {
  const { memberships, isLoading, error, refetch } = useMemberships();

  if (routesPreviewOpen()) {
    return <HomePage />;
  }

  if (isLoading) {
    return <FullPageLoader label="Cargando tu cuenta…" />;
  }

  if (error) {
    return <MembershipsLoadError onRetry={() => void refetch()} />;
  }

  if (needsEstablishmentOnboarding(memberships)) {
    return <Navigate to={CREATE_ESTABLISHMENT_PATH} replace />;
  }

  return <HomePage />;
}