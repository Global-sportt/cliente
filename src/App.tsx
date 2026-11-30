import { Route, Routes } from 'react-router-dom';
import { OwnerRoute } from './auth/OwnerRoute';
import { PermissionRoute, ProtectedRoute } from './auth/ProtectedRoute';
import { DashboardLayout } from './components/dashboard/DashboardLayout';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SpacesPage } from './pages/SpacesPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { CalendarPage } from './pages/dashboard/CalendarPage';
import { CourtsPage } from './pages/dashboard/CourtsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { ReportsPage } from './pages/dashboard/ReportsPage';
import { ReservationsPage } from './pages/dashboard/ReservationsPage';
import { SettingsPage } from './pages/dashboard/SettingsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/registro" element={<RegisterPage />} />
      <Route path="/recuperar" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<PermissionRoute permission="booking:read" />}>
          <Route path="/" element={<HomePage />} />
        </Route>

        <Route
          path="/panel/:establishmentId"
          element={<PermissionRoute permission="establishment:read" />}
        >
          <Route path="espacios" element={<SpacesPage />} />
          <Route element={<PermissionRoute permission="report:read" />}>
            <Route path="recaudo" element={<CollectionsPage />} />
          </Route>
        </Route>

        <Route element={<PermissionRoute permission="report:read" />}>
          <Route element={<OwnerRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/panel" element={<DashboardPage />} />
              <Route path="/panel/canchas" element={<CourtsPage />} />
              <Route path="/panel/reservas" element={<ReservationsPage />} />
              <Route path="/panel/calendario" element={<CalendarPage />} />
              <Route path="/panel/reportes" element={<ReportsPage />} />
              <Route path="/panel/configuracion" element={<SettingsPage />} />
            </Route>
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
