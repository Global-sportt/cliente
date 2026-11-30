import { Link } from 'react-router-dom';
import type { PermissionCode } from '../auth/permissions';

export function AccessDeniedPage({
  permission,
}: {
  permission: PermissionCode;
}) {
  return (
    <main className="app-main access-denied">
      <section className="panel" aria-labelledby="denied-title">
        <p className="eyebrow">Acceso denegado</p>
        <h1 id="denied-title">No tienes permiso para esta pantalla</h1>
        <p>
          Tu sesión está activa, pero no incluye la clave{' '}
          <code>{permission}</code> para este establecimiento. Si crees que es
          un error, pide a un dueño que revise tu membresía.
        </p>
        <p className="access-denied-hint">
          La API también responderá 403: esta pantalla solo evita mostrarte
          contenido que no puedes operar.
        </p>
        <div className="inline-actions">
          <Link className="button button-primary button-compact" to="/">
            Volver a mi cuenta
          </Link>
          <Link className="button button-ghost button-compact" to="/panel">
            Ir al panel
          </Link>
        </div>
      </section>
    </main>
  );
}
