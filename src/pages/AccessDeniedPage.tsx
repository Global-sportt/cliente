import { Link } from 'react-router-dom';
import type { CapabilityCode } from '../api/capabilities';
import type { MembershipStatus } from '../api/establishments';
import type { PermissionScopeRequirement } from '../auth/permissionScope';

type InactiveMembership = Exclude<MembershipStatus, 'active'>;

const MEMBERSHIP_COPY: Record<
  InactiveMembership,
  { title: string; body: string }
> = {
  invited: {
    title: 'Tu invitación está pendiente',
    body: 'Aún no aceptaste la invitación a esta sede. Acéptala para poder operar el panel.',
  },
  suspended: {
    title: 'Tu membresía está suspendida',
    body: 'Un dueño de la sede debe reactivar tu membresía antes de que vuelvas a tener acceso.',
  },
  removed: {
    title: 'Tu membresía fue retirada',
    body: 'Ya no perteneces a esta sede. Pide una nueva invitación a un dueño si necesitas volver.',
  },
};

const NO_MEMBERSHIP = {
  title: 'No tienes membresía en esta sede',
  body: 'Tu cuenta no está vinculada a este establecimiento. Pide una invitación a un dueño para operarlo.',
};

const SCOPE_LABELS: Record<PermissionScopeRequirement, string> = {
  tenant: 'sede',
  platform: 'plataforma',
  own: 'propio',
  any: 'cualquiera',
};

export function AccessDeniedPage({
  permission,
  capability,
  capabilityUnverified = false,
  capabilityUnverifiedReason = 'not-published',
  onRetry,
  scope = 'tenant',
  membershipStatus,
}: {
  permission: string;
  capability?: CapabilityCode;
  /**
   * El plan no se pudo verificar (404 del endpoint o fallo al leerlo). Se
   * deniega igual, pero el texto no afirma que el plan carezca de la función.
   */
  capabilityUnverified?: boolean;
  /**
   * `not-published`: la API no publica `/capabilities` (404). `unavailable`:
   * la lectura falló (5xx, red): es recuperable y se ofrece reintentar.
   */
  capabilityUnverifiedReason?: 'not-published' | 'unavailable';
  onRetry?: () => void;
  scope?: PermissionScopeRequirement;
  membershipStatus?: MembershipStatus | null;
}) {
  const membership =
    membershipStatus === null
      ? NO_MEMBERSHIP
      : membershipStatus && membershipStatus !== 'active'
        ? MEMBERSHIP_COPY[membershipStatus]
        : null;

  return (
    <main className="app-main access-denied">
      <section className="panel" aria-labelledby="denied-title">
        <p className="eyebrow">Acceso denegado</p>
        <h1 id="denied-title">
          {membership
            ? membership.title
            : capabilityUnverified
              ? 'No pudimos verificar el plan de esta sede'
              : capability
                ? 'Tu plan no incluye esta función'
                : 'No tienes permiso para esta pantalla'}
        </h1>

        {membership ? (
          <p>{membership.body}</p>
        ) : capabilityUnverified && capabilityUnverifiedReason === 'unavailable' ? (
          <p>
            La API respondió con un error al leer las capacidades de este
            establecimiento, así que no podemos confirmar que la capacidad{' '}
            <code>{capability ?? 'requerida'}</code> esté contratada. Sin esa
            confirmación no abrimos la pantalla ni sus controles: reintenta en
            unos segundos.
          </p>
        ) : capabilityUnverified ? (
          <p>
            La API no publicó las capacidades de este establecimiento, así que
            no podemos confirmar que la capacidad{' '}
            <code>{capability ?? 'requerida'}</code> esté contratada. Sin esa
            confirmación no abrimos la pantalla: pide a un dueño que revise el
            plan de la sede.
          </p>
        ) : capability ? (
          <p>
            Tu sesión está activa, pero el plan de este establecimiento no
            incluye la capacidad <code>{capability}</code>. Si crees que es un
            error, pide a un dueño que revise el plan contratado.
          </p>
        ) : (
          <p>
            Tu sesión está activa, pero no incluye la clave{' '}
            <code>{permission}</code> con alcance <code>{SCOPE_LABELS[scope]}</code>{' '}
            en este establecimiento. Si crees que es un error, pide a un dueño
            que revise tu membresía.
          </p>
        )}

        <p className="access-denied-hint">
          {capabilityUnverified && capabilityUnverifiedReason === 'unavailable'
            ? 'No hemos abierto la pantalla: la comprobación del plan es recuperable y la API sigue siendo la autoridad.'
            : 'La API también responderá 403: esta pantalla solo evita mostrarte contenido que no puedes operar.'}
        </p>

        <div className="inline-actions">
          {onRetry ? (
            <button
              className="button button-primary button-compact"
              type="button"
              onClick={onRetry}
            >
              Reintentar
            </button>
          ) : null}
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
