import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { OwnerRoute } from './auth/OwnerRoute';
import { CREATE_ESTABLISHMENT_PATH } from './auth/managedEstablishments';
import { LEGACY_CREDITS_PATH, LEGACY_SHIFT_PATHS, PANEL_ACCESS, SHIFT_VIEWS, type PanelSectionPath } from './auth/panelAccess';
import { PermissionRoute, ProtectedRoute } from './auth/ProtectedRoute';
import { useActiveEstablishmentId, resolveActiveEstablishmentId } from './dashboard/activeVenue';
import { useOwnerCourts } from './dashboard/useOwnerCourts';
import { DashboardLayout } from './components/dashboard/DashboardLayout';
import { DayCloseNoticeRoute } from './dashboard/DayCloseNoticeRoute';
import { PublicLayout } from './components/public/PublicLayout';
import { EventosLayout } from './components/EventosLayout';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { CreateEstablishmentPage } from './pages/CreateEstablishmentPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { RootPage } from './pages/RootPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SpacesPage } from './pages/SpacesPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { FaqPage } from './pages/public/FaqPage';
import { HowItWorksPage } from './pages/public/HowItWorksPage';
import { JoinPage } from './pages/public/JoinPage';
import { LegalPage } from './pages/public/LegalPage';
import { UseAppPage } from './pages/public/UseAppPage';
import { CityVenuesPage } from './pages/CityVenuesPage';
import { SiteMapPage } from './pages/SiteMapPage';
import { SportVenuesPage } from './pages/SportVenuesPage';
import { VenueDetailPage } from './pages/VenueDetailPage';
import { VenuesPage } from './pages/VenuesPage';
import { CalendarPage } from './pages/dashboard/CalendarPage';
import { ChatInboxPage } from './pages/dashboard/ChatInboxPage';
import { CodigosPage } from './pages/dashboard/CodigosPage';
import { CourtsPage } from './pages/dashboard/CourtsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { EstablecimientosPage } from './pages/dashboard/EstablecimientosPage';
import { NoticiasPage } from './pages/dashboard/NoticiasPage';
import { NotificationsPage } from './pages/dashboard/NotificationsPage';
import { ShiftsPage } from './pages/dashboard/ShiftsPage';
import { ShiftOverviewPage } from './pages/dashboard/ShiftOverviewPage';
import { TeamPage } from './pages/dashboard/TeamPage';
import { MasterEstablishmentsPage } from './pages/dashboard/MasterEstablishmentsPage';
import { MasterPlansPage } from './pages/dashboard/MasterPlansPage';
import { MarketingPage } from './pages/dashboard/MarketingPage';
import { PasswordsPage } from './pages/dashboard/PasswordsPage';
import { PromocionesPage } from './pages/dashboard/PromocionesPage';
import { ReportsPage } from './pages/dashboard/ReportsPage';
import { CreditLedgerPage } from './pages/dashboard/CreditLedgerPage';
import { EventosPage } from './pages/dashboard/EventosPage';
import { EventoDetallePage } from './pages/dashboard/EventoDetallePage';
import { EventosVitrinaPage } from './pages/EventosVitrinaPage';
import { EventoJugadorPage } from './pages/EventoJugadorPage';
import { ReservationsPage } from './pages/dashboard/ReservationsPage';
import { SettingsPage } from './pages/dashboard/SettingsPage';
import { BookingPaymentReturnPage } from './pages/BookingPaymentReturnPage';
import { ClientBookingsPage } from './pages/ClientBookingsPage';
import { ClientBookingDetailPage } from './pages/ClientBookingDetailPage';
import { ClientChatPage } from './pages/ClientChatPage';
import { PublicBookingPaymentPage } from './pages/PublicBookingPaymentPage';
import { PublicConvocatoriasPage } from './pages/PublicConvocatoriasPage';
import { PublicEventoDetailPage } from './pages/PublicEventoDetailPage';
import { PublicEventosPage } from './pages/PublicEventosPage';
import { PublicNewsDetailPage } from './pages/PublicNewsDetailPage';
import { PublicNewsPage } from './pages/PublicNewsPage';
import { PublicPlansPage } from './pages/PublicPlansPage';
import { PlansPage } from './pages/dashboard/PlansPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* CTA público y asistente comparten ruta: /crear-establecimiento es el alta real. */}
      <Route path={CREATE_ESTABLISHMENT_PATH} element={<CreateEstablishmentPage />} />
      <Route path="/registro/establecimiento" element={<LegacyEstablishmentRoute />} />
      <Route path="/recuperar" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/pagar/reserva/:bookingId" element={<PublicBookingPaymentPage />} />
      <Route path="/reservas/:bookingId" element={<BookingPaymentReturnPage />} />
      <Route path="/planes" element={<PublicPlansPage />} />
      <Route path="/sedes" element={<VenuesPage />} />
      <Route path="/sedes/ciudad/:city" element={<CityVenuesPage />} />
      <Route path="/sedes/deporte/:sport" element={<SportVenuesPage />} />
      <Route path="/sedes/:slug" element={<VenueDetailPage />} />
      <Route path="/mapa-del-sitio" element={<SiteMapPage />} />
      <Route path="/" element={<RootPage />} />
      <Route path="/noticias" element={<PublicNewsPage />} />
      <Route path="/noticias/:newsId" element={<PublicNewsDetailPage />} />
      <Route path="/convocatorias" element={<PublicConvocatoriasPage />} />

      <Route element={<PublicLayout />}>
        {/* Vitrina pública de eventos: no reemplaza el portal autenticado
            `/eventos`, que conserva la inscripción real. */}
        <Route path="/eventos-publicos" element={<PublicEventosPage />} />
        <Route path="/eventos-publicos/:eventId" element={<PublicEventoDetailPage />} />
        <Route path="/quienes-somos" element={<AboutPage />} />
        <Route path="/como-funciona" element={<HowItWorksPage />} />
        <Route path="/unete" element={<JoinPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/contacto" element={<ContactPage />} />
        <Route path="/usar-la-app" element={<UseAppPage />} />
        <Route path="/terminos" element={<LegalPage slug="terminos" />} />
        <Route path="/privacidad" element={<LegalPage slug="privacidad" />} />
        <Route
          path="/tratamiento-de-datos"
          element={<LegalPage slug="tratamiento-de-datos" />}
        />
        <Route path="/pagos" element={<LegalPage slug="pagos" />} />
        <Route path="/cancelaciones" element={<LegalPage slug="cancelaciones" />} />
        {/* Ruta desconocida dentro del sitio: conserva cabecera y pie. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>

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
        <Route element={<EventosLayout />}>
          <Route path="/eventos" element={<EventosVitrinaPage />} />
          <Route path="/eventos/:competitionId" element={<EventoJugadorPage />} />
        </Route>

        {/* Aviso de cierre de día: el enlace histórico llega con la sede y la
            fecha; el guard resuelve `:establishmentId`, así que solo entra
            quien puede leer esa sede y nunca se muestra otra. */}
        <Route
          path="/establecimientos/:establishmentId/cierres/:fecha"
          element={<PermissionRoute permission="shift:read" scope="tenant" />}
        >
          <Route index element={<DayCloseNoticeRoute />} />
        </Route>

        <Route
          path="/panel/:establishmentId/espacios"
          element={
            <PermissionRoute permission="establishment:read" scope="tenant" />
          }
        >
          <Route
            element={<PermissionRoute permission="space:read" scope="tenant" />}
          >
            <Route index element={<SpacesPage />} />
          </Route>
        </Route>

        <Route
          path="/panel/:establishmentId/recaudo"
          element={
            <PermissionRoute permission="establishment:read" scope="tenant" />
          }
        >
          <Route
            element={<PermissionRoute permission="report:read" scope="tenant" />}
          >
            <Route index element={<CollectionsPage />} />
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
            <Route path={SHIFT_VIEWS.history.path} element={<PanelGuard section="/panel/operacion"><ShiftOverviewPage /></PanelGuard>} />
            {LEGACY_SHIFT_PATHS.map((path) => (
              <Route
                key={path}
                path={path}
                element={<LegacyTurnosRedirect />}
              />
            ))}
            <Route path={PANEL_ACCESS['/panel/equipo'].path} element={<PanelGuard section="/panel/equipo"><TeamPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/chat'].path} element={<PanelGuard section="/panel/chat"><ChatInboxPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/notificaciones'].path} element={<PanelGuard section="/panel/notificaciones"><NotificationsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/noticias'].path} element={<PanelGuard section="/panel/noticias"><NoticiasPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/promociones'].path} element={<PanelGuard section="/panel/promociones"><PromocionesPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/codigos'].path} element={<PanelGuard section="/panel/codigos"><CodigosPage /></PanelGuard>} />
            <Route path={LEGACY_CREDITS_PATH} element={<Navigate to={PANEL_ACCESS['/panel/cartera'].path} replace />} />
            <Route path={PANEL_ACCESS['/panel/cartera'].path} element={<PanelGuard section="/panel/cartera"><CreditLedgerPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/calendario'].path} element={<PanelGuard section="/panel/calendario"><CalendarPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/eventos'].path} element={<PanelGuard section="/panel/eventos"><EventosPage /></PanelGuard>} />
            <Route path={`${PANEL_ACCESS['/panel/eventos'].path}/:competitionId`} element={<PanelGuard section="/panel/eventos"><EventoDetallePage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/reportes'].path} element={<PanelGuard section="/panel/reportes"><ReportsPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/planes'].path} element={<PanelGuard section="/panel/planes"><PlansPage /></PanelGuard>} />
            <Route path={PANEL_ACCESS['/panel/configuracion'].path} element={<PanelGuard section="/panel/configuracion"><SettingsPage /></PanelGuard>} />
            <Route path="/panel/contrasenas" element={<PasswordsPage />} />
            <Route path="/panel/admin/planes" element={<MasterPlansPage />} />
            <Route path="/panel/admin/marketing" element={<MarketingPage />} />
            <Route
              path="/panel/admin/establecimientos"
              element={<MasterEstablishmentsPage />}
            />
            {/* Ruta desconocida del panel: conserva el layout y la sesión. */}
            <Route path="/panel/*" element={<NotFoundPage />} />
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
 *
 * La URL del panel no lleva la sede en el path, así que el guard resuelve la
 * misma sede activa que pinta el menú (`resolveActiveEstablishmentId`): sin
 * eso la capacidad del plan se evaluaría contra ninguna sede.
 */
function PanelGuard({
  section,
  children,
}: {
  section: PanelSectionPath;
  children: ReactNode;
}) {
  const access = PANEL_ACCESS[section];
  const pickedVenueId = useActiveEstablishmentId();
  const { venues } = useOwnerCourts();
  const establishmentId = resolveActiveEstablishmentId(pickedVenueId, venues);
  return (
    <PermissionRoute
      permission={access.permission}
      scope={access.scope}
      capability={access.capability}
      platformPermission={access.platformPermission}
      establishmentId={establishmentId}
    >
      {children}
    </PermissionRoute>
  );
}

/** Rutas anteriores de historial y reportes: conservan sede y turno. */
function LegacyTurnosRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={{ pathname: SHIFT_VIEWS.history.path, search: location.search }}
      replace
    />
  );
}

/** Ruta anterior del alta: conserva el estado y el borrador al redirigir. */
function LegacyEstablishmentRoute() {
  const location = useLocation();
  return (
    <Navigate
      to={CREATE_ESTABLISHMENT_PATH}
      replace
      state={location.state}
    />
  );
}
