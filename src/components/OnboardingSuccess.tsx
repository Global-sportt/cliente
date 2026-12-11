import { Link } from 'react-router-dom';
import { RegisterUserLayout } from './RegisterUserLayout';

type RegistrationSuccessProps = {
  email: string;
  message: string;
  verificationToken?: string;
};

export function RegistrationSuccess({ email, message, verificationToken }: RegistrationSuccessProps) {
  return (
    <RegisterUserLayout>
      <div className="register-user-success">
        <span className="success-icon" aria-hidden="true">
          ✉
        </span>
        <h2>Revisa el correo del usuario</h2>
        <p>
          {message} Enviamos un enlace de verificación a{' '}
          <strong>{email}</strong>.
        </p>
        {verificationToken && (
          <div className="dev-box">
            <p>Entorno de desarrollo</p>
            <a
              className="text-link"
              href={`/verify-email?token=${encodeURIComponent(
                verificationToken,
              )}`}
            >
              Verificar este correo ahora
            </a>
          </div>
        )}
        <div className="register-user-success-actions">
          <Link
            className="button button-primary register-user-submit"
            to="/registro/establecimiento"
          >
            Crea tu establecimiento
          </Link>
          <Link className="button button-ghost register-user-submit-secondary" to="/login">
            Ir a iniciar sesión
          </Link>
        </div>
      </div>
    </RegisterUserLayout>
  );
}

export function EstablishmentSuccess({ name }: { name: string }) {
  return (
    <RegisterUserLayout
      title="Crea tu establecimiento"
      subtitle="Tu sede ya está lista en la plataforma"
    >
      <div className="register-user-success">
        <span className="success-icon" aria-hidden="true">
          ✓
        </span>
        <h2>Establecimiento creado</h2>
        <p>
          <strong>{name}</strong> quedó registrado con su cancha principal. Ya puedes
          configurar horarios, reservas y contenido desde el panel.
        </p>
        <div className="register-user-success-actions">
          <Link className="button button-primary register-user-submit" to="/panel">
            Ir al panel
          </Link>
        </div>
      </div>
    </RegisterUserLayout>
  );
}
