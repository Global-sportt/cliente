import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { OwnerRoute } from './auth/OwnerRoute';
import { PANEL_ACCESS, type PanelSectionPath } from './auth/panelAccess';
import { PermissionRoute, ProtectedRoute } from './auth/ProtectedRoute';
import { DashboardLayout } from './components/dashboard/DashboardLayout';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { RootPage } from './pages/RootPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterEstablishmentPage } from './pages/RegisterEstablishmentPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SpacesPage } from './pages/SpacesPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { CalendarPage } from './pages/dashboard/CalendarPage';
import { CodigosPage } from './pages/dashboard/CodigosPage';
import { CourtsPage } from './pages/dashboard/CourtsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { EstablecimientosPage } from './pages/dashboard/EstablecimientosPage';
import { NoticiasPage } from './pages/dashboard/NoticiasPage';
import { NotificationsPage } from './pages/dashboard/NotificationsPage';
import { ShiftsPage } from './pages/dashboard/ShiftsPage';
import { TeamPage } from './pages/dashboard/TeamPage';
import { PasswordsPage } from './pages/dashboard/PasswordsPage';
import { PromocionesPage } from './pages/dashboard/PromocionesPage';
import { ReportsPage } from './pages/dashboard/ReportsPage';
import { CreditsPage } from './pages/dashboard/CreditsPage';
import { ReservationsPage } from './pages/dashboard/ReservationsPage';
import { SettingsPage } from './pages/dashboard/SettingsPage';
import { BookingPaymentReturnPage } from './pages/BookingPaymentReturnPage';
import { PublicBookingPaymentPage } from './pages/PublicBookingPaymentPage';
import { PublicPlansPage } from './pages/PublicPlansPage';
import { PlansPage } from './pages/dashboard/PlansPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/registro" element={<RegisterPage />} />
      <Route path="/registro/establecimiento" element={<RegisterEstablishmentPage />} />
      <Route path="/crear-establecimiento" element={<RegisterEstablishmentPage />} />
      <Route path="/recuperar" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/pagar/reserva/:bookingId" element={<PublicBookingPaymentPage />} />
      <Route path="/reservas/:bookingId" element={<BookingPaymentReturnPage />} />
      <Route path="/planes" element={<PublicPlansPage />} />
      <Route path="/" element={<RootPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/cuenta" element={<HomePage />} />

        <Route
          path="/panel/:establishmentId"
          element={
            <PermissionRoute permission="establishment:read" scope="tenant" />
          }
        >
          <Route
            element={<PermissionRoute permission="space:read" scope="tenant" />}
          >
            <Route path="espacios" element={<SpacesPage />} />
          </Route>

          <Route
            element={<PermissionRoute permission="report:read" scope="tenant" />}
          >
            <Route path="recaudo" element={<CollectionsPage />} />
          </Route>
        </Route>

        {/* Solo sesión: el panel de muestra decide aparte si hay una sede. */}
        <Route element={<OwnerRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path={PANEL_ACCESS['/panel'].path} element={<PanelGuard section="/panel"><DashboardPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/establecimientos'].path} element={<PanelGuard section="/panel/establecimientos"><EstablecimientosPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/canchas'].path} element={<PanelGuard section="/panel/canchas"><CourtsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/reservas'].path} element={<PanelGuard section="/panel/reservas"><ReservationsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/operacion'].path} element={<PanelGuard section="/panel/operacion"><ShiftsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/equipo'].path} element={<PanelGuard section="/panel/equipo"><TeamPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/notificaciones'].path} element={<PanelGuard section="/panel/notificaciones"><NotificationsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/noticias'].path} element={<PanelGuard section="/panel/noticias"><NoticiasPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/promociones'].path} element={<PanelGuard section="/panel/promociones"><PromocionesPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/codigos'].path} element={<PanelGuard section="/panel/codigos"><CodigosPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/creditos'].path} element={<PanelGuard section="/panel/creditos"><CreditsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/calendario'].path} element={<PanelGuard section="/panel/calendario"><CalendarPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/reportes'].path} element={<PanelGuard section="/panel/reportes"><ReportsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/planes'].path} element={<PanelGuard section="/panel/planes"><PlansPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/configuracion'].path} element={<PanelGuard section="/panel/configuracion"><SettingsPage /></PanelGuard>} />
            <Route path="/panel/contrasenas" element={<PasswordsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

/**
 * Envuelve una pantalla del panel con la declaración de `panelAccess`: la
 * misma que usa el menú. Sin la clave o la capacidad, la página no se monta.
 */
function PanelGuard({
  section,
  children,
}: {
  section: PanelSectionPath;
  children: ReactNode;
}) {
  const access = PANEL_ACCESS[section];
  return (
    <PermissionRoute
      permission={access.permission}
      scope={access.scope}
      capability={access.capability}
    >
      {children}
    </PermissionRoute>
  );
}
