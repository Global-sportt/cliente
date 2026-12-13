import type { Call } from '../api/calls';

/**
 * Reglas de presentación de una convocatoria.
 *
 * El estado real lo decide el servidor: `status` es `open | closed |
 * cancelled` y `remainingSlots` ya viene calculado. El cliente solo traduce
 * eso a la UI y evita ofrecer acciones que la API rechazaría. Una reserva
 * tiene a lo sumo una convocatoria y el organizador no ocupa cupo.
 */
export const CONVOCATORIA_MIN_SLOTS = 1;
export const CONVOCATORIA_MAX_SLOTS = 50;
export const CONVOCATORIA_DESCRIPTION_MIN = 10;
export const CONVOCATORIA_DESCRIPTION_MAX = 1000;

export type Convocatoria = Call;

export type ConvocatoriaState = 'open' | 'full' | 'closed';

export function slotsLeft(convocatoria: Convocatoria): number {
  return Math.max(0, convocatoria.remainingSlots);
}

export function convocatoriaState(
  convocatoria: Convocatoria,
): ConvocatoriaState {
  if (convocatoria.status !== 'open') return 'closed';
  if (slotsLeft(convocatoria) === 0) return 'full';
  return 'open';
}

export function convocatoriaStateLabel(state: ConvocatoriaState): string {
  if (state === 'full') return 'Cupos completos';
  if (state === 'closed') return 'Cerrada';
  return 'Abierta';
}

/**
 * El listado público no envía identidades: `organizedByMe`/`joinedByMe` ya
 * vienen del servidor. En el detalle se compara con `createdByUserId` y con
 * los `participants`, que sí viajan.
 */
export function isOrganizer(
  convocatoria: Convocatoria,
  userId: string | null | undefined,
): boolean {
  if (typeof convocatoria.organizedByMe === 'boolean') {
    return convocatoria.organizedByMe;
  }
  return Boolean(userId) && convocatoria.createdByUserId === userId;
}

export function hasJoined(
  convocatoria: Convocatoria,
  userId: string | null | undefined,
): boolean {
  if (typeof convocatoria.joinedByMe === 'boolean') {
    return convocatoria.joinedByMe;
  }
  if (!userId) return false;
  return (convocatoria.participants ?? []).some(
    (participant) => participant.userId === userId,
  );
}

export type JoinReason =
  | 'NOT_FOUND'
  | 'CLOSED'
  | 'FULL'
  | 'ALREADY_JOINED'
  | 'OWNER';

export type JoinResult = { ok: true } | { ok: false; reason: JoinReason };

export function joinReasonMessage(reason: JoinReason): string {
  switch (reason) {
    case 'NOT_FOUND':
      return 'Esa convocatoria ya no existe.';
    case 'CLOSED':
      return 'La convocatoria ya cerró.';
    case 'FULL':
      return 'Ya no quedan cupos.';
    case 'ALREADY_JOINED':
      return 'Ya estás anotado en esta convocatoria.';
    case 'OWNER':
      return 'Esta convocatoria la lanzaste tú.';
  }
}

/** Comprueba si un jugador puede unirse según el estado que sirvió la API. */
export function canJoin(
  convocatoria: Convocatoria,
  userId: string | null | undefined,
): JoinResult {
  if (isOrganizer(convocatoria, userId)) {
    return { ok: false, reason: 'OWNER' };
  }
  if (hasJoined(convocatoria, userId)) {
    return { ok: false, reason: 'ALREADY_JOINED' };
  }
  const state = convocatoriaState(convocatoria);
  if (state === 'closed') return { ok: false, reason: 'CLOSED' };
  if (state === 'full') return { ok: false, reason: 'FULL' };
  return { ok: true };
}

export interface ConvocatoriaDraft {
  description: string;
  slots: number | '';
}

export function validateConvocatoriaDraft(
  draft: ConvocatoriaDraft,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const description = draft.description.trim();

  if (description.length < CONVOCATORIA_DESCRIPTION_MIN) {
    errors.description = `Describe la convocatoria en al menos ${CONVOCATORIA_DESCRIPTION_MIN} caracteres.`;
  } else if (description.length > CONVOCATORIA_DESCRIPTION_MAX) {
    errors.description = `La descripción no puede superar ${CONVOCATORIA_DESCRIPTION_MAX} caracteres.`;
  }

  const slots = Number(draft.slots);
  if (draft.slots === '' || !Number.isInteger(slots)) {
    errors.slots = 'Escribe cuántos cupos ofreces.';
  } else if (slots < CONVOCATORIA_MIN_SLOTS || slots > CONVOCATORIA_MAX_SLOTS) {
    errors.slots = `Los cupos deben estar entre ${CONVOCATORIA_MIN_SLOTS} y ${CONVOCATORIA_MAX_SLOTS}.`;
  }

  return errors;
}

/** Fecha de publicación de la convocatoria, no la del partido (no existe). */
export function formatConvocatoriaDate(
  isoInstant: string,
  timeZone = 'America/Bogota',
): string {
  const date = new Date(isoInstant);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(date);
}
