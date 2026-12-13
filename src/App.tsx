import { Route, Routes } from 'react-router-dom';
import { OwnerRoute } from './auth/OwnerRoute';
import { PermissionRoute, ProtectedRoute } from './auth/ProtectedRoute';
import { DashboardLayout } from './components/dashboard/DashboardLayout';
import { EventosLayout } from './components/EventosLayout';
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
import { CityVenuesPage } from './pages/CityVenuesPage';
import { SiteMapPage } from './pages/SiteMapPage';
import { SportVenuesPage } from './pages/SportVenuesPage';
import { VenueDetailPage } from './pages/VenueDetailPage';
import { VenuesPage } from './pages/VenuesPage';
import { CalendarPage } from './pages/dashboard/CalendarPage';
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
import { EventosPage } from './pages/dashboard/EventosPage';
import { EventoDetallePage } from './pages/dashboard/EventoDetallePage';
import { EventosVitrinaPage } from './pages/EventosVitrinaPage';
import { EventoJugadorPage } from './pages/EventoJugadorPage';
import { ReservationsPage } from './pages/dashboard/ReservationsPage';
import { SettingsPage } from './pages/dashboard/SettingsPage';
import { BookingPaymentReturnPage } from './pages/BookingPaymentReturnPage';
import { PublicBookingPaymentPage } from './pages/PublicBookingPaymentPage';
import { PublicConvocatoriasPage } from './pages/PublicConvocatoriasPage';
import { PublicNewsDetailPage } from './pages/PublicNewsDetailPage';
import { PublicNewsPage } from './pages/PublicNewsPage';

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
      <Route path="/sedes" element={<VenuesPage />} />
      <Route path="/sedes/ciudad/:city" element={<CityVenuesPage />} />
      <Route path="/sedes/deporte/:sport" element={<SportVenuesPage />} />
      <Route path="/sedes/:slug" element={<VenueDetailPage />} />
      <Route path="/mapa-del-sitio" element={<SiteMapPage />} />
      <Route path="/" element={<RootPage />} />
      <Route path="/noticias" element={<PublicNewsPage />} />
      <Route path="/noticias/:newsId" element={<PublicNewsDetailPage />} />
      <Route path="/convocatorias" element={<PublicConvocatoriasPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/cuenta" element={<HomePage />} />
        <Route element={<EventosLayout />}>
          <Route path="/eventos" element={<EventosVitrinaPage />} />
          <Route path="/eventos/:competitionId" element={<EventoJugadorPage />} />
        </Route>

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
            <Route path="/panel/notificaciones" element={<NotificationsPage />} />
            <Route path="/panel/noticias" element={<NoticiasPage />} />
            <Route path="/panel/promociones" element={<PromocionesPage />} />
            <Route path="/panel/codigos" element={<CodigosPage />} />
            <Route path="/panel/creditos" element={<CreditsPage />} />
            <Route path="/panel/calendario" element={<CalendarPage />} />
            <Route path="/panel/eventos" element={<EventosPage />} />
            <Route path="/panel/eventos/:competitionId" element={<EventoDetallePage />} />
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
