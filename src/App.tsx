import { Route, Routes } from 'react-router-dom';
import { OwnerRoute } from './auth/OwnerRoute';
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
import { ChatInboxPage } from './pages/dashboard/ChatInboxPage';
import { CodigosPage } from './pages/dashboard/CodigosPage';
import { CourtsPage } from './pages/dashboard/CourtsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { EstablecimientosPage } from './pages/dashboard/EstablecimientosPage';
import { NoticiasPage } from './pages/dashboard/NoticiasPage';
import { NotificationsPage } from './pages/dashboard/NotificationsPage';
import { PasswordsPage } from './pages/dashboard/PasswordsPage';
import { PromocionesPage } from './pages/dashboard/PromocionesPage';
import { ReportsPage } from './pages/dashboard/ReportsPage';
import { CreditsPage } from './pages/dashboard/CreditsPage';
import { CreditLedgerPage } from './pages/dashboard/CreditLedgerPage';
import { ReservationsPage } from './pages/dashboard/ReservationsPage';
import { SettingsPage } from './pages/dashboard/SettingsPage';
import { BookingPaymentReturnPage } from './pages/BookingPaymentReturnPage';
import { ClientBookingsPage } from './pages/ClientBookingsPage';
import { ClientBookingDetailPage } from './pages/ClientBookingDetailPage';
import { ClientChatPage } from './pages/ClientChatPage';
import { PublicBookingPaymentPage } from './pages/PublicBookingPaymentPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/registro" element={<RegisterPage />} />
      <Route path="/registro/establecimiento" element={<RegisterEstablishmentPage />} />
      <Route path="/recuperar" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/pagar/reserva/:bookingId" element={<PublicBookingPaymentPage />} />
      <Route path="/reservas/:bookingId" element={<BookingPaymentReturnPage />} />
      <Route path="/" element={<RootPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/cuenta" element={<HomePage />} />
        <Route path="/cuenta/reservas" element={<ClientBookingsPage />} />
        <Route
          path="/cuenta/reservas/:bookingId"
          element={<ClientBookingDetailPage />}
        />
        <Route
          path="/cuenta/chat/:establishmentId"
          element={<ClientChatPage />}
        />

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
            <Route path="/panel" element={<DashboardPage />} />
            <Route path="/panel/establecimientos" element={<EstablecimientosPage />} />
            <Route path="/panel/canchas" element={<CourtsPage />} />
            <Route path="/panel/reservas" element={<ReservationsPage />} />
            <Route path="/panel/chat" element={<ChatInboxPage />} />
            <Route path="/panel/notificaciones" element={<NotificationsPage />} />
            <Route path="/panel/noticias" element={<NoticiasPage />} />
            <Route path="/panel/promociones" element={<PromocionesPage />} />
            <Route path="/panel/codigos" element={<CodigosPage />} />
            <Route path="/panel/creditos" element={<CreditsPage />} />
            <Route path="/panel/cartera" element={<CreditLedgerPage />} />
            <Route path="/panel/calendario" element={<CalendarPage />} />
            <Route path="/panel/reportes" element={<ReportsPage />} />
            <Route path="/panel/configuracion" element={<SettingsPage />} />
            <Route path="/panel/contrasenas" element={<PasswordsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
