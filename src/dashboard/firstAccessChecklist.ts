import type { EstablishmentDetail, SpaceSummary } from '../api/establishments';
import { venueEditorHref } from './venueEditor';

/**
 * Checklist de primer acceso del dueño.
 *
 * Las señales salen de la API real: los datos de la sede (`GET
 * /establishments/:id`), sus espacios (`GET /establishments/:id/spaces`) y su
 * llave de transferencia. Nunca se inventa un paso cumplido: si la API no
 * expone el dato, el paso queda pendiente.
 */
export type FirstAccessStepId = 'venue' | 'space' | 'schedule' | 'payment' | 'transferKey';

export interface FirstAccessStep {
  id: FirstAccessStepId;
  label: string;
  hint: string;
  href: string;
  done: boolean;
  /** La llave solo aplica cuando la sede cobra por transferencia. */
  optional: boolean;
}

export interface FirstAccessInput {
  establishmentId: string;
  establishment: EstablishmentDetail | undefined;
  spaces: readonly SpaceSummary[];
  /**
   * Si la sede cobra por transferencia. La API todavía no publica los métodos
   * habilitados, así que se deduce de la llave configurada: sin llave el paso
   * se ofrece; con llave ya está cumplido.
   */
  transfersEnabled?: boolean;
}

function filled(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

/** Un espacio cuenta como «abierto» si declara al menos un día con horario. */
export function hasSchedule(space: SpaceSummary): boolean {
  return space.operatingHours.some(
    (hour) => hour.closesAtMinutes > hour.opensAtMinutes,
  );
}

/** Hay tarifa publicable cuando el espacio activo tiene precio base > 0. */
export function hasPrice(space: SpaceSummary): boolean {
  if (space.status !== 'active' || !space.basePriceMinor) return false;
  try {
    return BigInt(space.basePriceMinor) > 0n;
  } catch {
    return false;
  }
}

export function buildFirstAccessChecklist({
  establishmentId,
  establishment,
  spaces,
  transfersEnabled = true,
}: FirstAccessInput): FirstAccessStep[] {
  const base = `/panel/${establishmentId}`;
  // Los dos datos de la sede que se editan aquí viven en su perfil: el paso
  // abre el editor de esta sede concreta, no el listado genérico.
  const profileHref = venueEditorHref(establishmentId);
  const activeSpaces = spaces.filter((space) => space.status === 'active');
  const venueDone =
    filled(establishment?.address) &&
    filled(establishment?.city) &&
    filled(establishment?.contactPhone);

  return [
    {
      id: 'venue',
      label: 'Completa los datos de tu sede',
      hint: 'Dirección, ciudad y teléfono de contacto.',
      href: profileHref,
      done: venueDone,
      optional: false,
    },
    {
      id: 'space',
      label: 'Crea tu primera cancha',
      hint: 'Nombre, deporte y duración del turno.',
      href: `${base}/espacios`,
      done: activeSpaces.length > 0,
      optional: false,
    },
    {
      id: 'schedule',
      label: 'Define el horario de atención',
      hint: 'Días y horas en que se puede reservar.',
      href: `${base}/espacios`,
      done: activeSpaces.some(hasSchedule),
      optional: false,
    },
    {
      id: 'payment',
      label: 'Fija el precio de la cancha',
      hint: 'Sin tarifa no se puede cobrar ni generar enlaces de pago.',
      href: `${base}/espacios`,
      done: activeSpaces.some(hasPrice),
      optional: false,
    },
    {
      id: 'transferKey',
      label: 'Agrega la llave de transferencia',
      hint: 'Solo si cobras por transferencia: se muestra al jugador al reservar.',
      href: profileHref,
      done: filled(establishment?.transferKey),
      optional: !transfersEnabled,
    },
  ];
}

/** Pasos que se muestran: los opcionales solo si aplican. */
export function visibleSteps(steps: readonly FirstAccessStep[]): FirstAccessStep[] {
  return steps.filter((step) => !step.optional);
}

export function completedCount(steps: readonly FirstAccessStep[]): number {
  return steps.filter((step) => step.done).length;
}

const DISMISS_PREFIX = 'reservas:first-access-dismissed:v1';

export function firstAccessDismissKey(establishmentId: string): string {
  return `${DISMISS_PREFIX}:${establishmentId}`;
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isFirstAccessDismissed(establishmentId: string): boolean {
  return storage()?.getItem(firstAccessDismissKey(establishmentId)) === '1';
}

export function dismissFirstAccess(establishmentId: string): void {
  storage()?.setItem(firstAccessDismissKey(establishmentId), '1');
}

export function restoreFirstAccess(establishmentId: string): void {
  storage()?.removeItem(firstAccessDismissKey(establishmentId));
}
