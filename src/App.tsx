import { Route, Routes } from 'react-router-dom';
import { PermissionRoute, ProtectedRoute } from './auth/ProtectedRoute';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PanelPage } from './pages/PanelPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SpacesPage } from './pages/SpacesPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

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

        <Route element={<PermissionRoute permission="booking:read" />}>
          <Route path="/panel" element={<PanelPage />} />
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
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
