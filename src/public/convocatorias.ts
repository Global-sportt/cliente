import type { FieldErrors } from '../mocks/ownerContent';

/**
 * Convocatorias: una reserva propia convoca jugadores hasta llenar sus cupos.
 *
 * Estas reglas son las que la API deberá imponer con una transacción; el
 * cliente las replica para la UX y para no mostrar acciones imposibles.
 */
export const CONVOCATORIA_MIN_SLOTS = 1;
export const CONVOCATORIA_MAX_SLOTS = 50;
export const CONVOCATORIA_DESCRIPTION_MIN = 10;
export const CONVOCATORIA_DESCRIPTION_MAX = 1000;

export interface Convocatoria {
  id: string;
  establishmentId: string;
  bookingId: string;
  /** Nombre de la cancha si la reserva lo trae; null si no hay dato. */
  spaceName: string | null;
  startsAt: string;
  description: string;
  slots: number;
  participants: string[];
  createdByUserId: string;
  createdAt: string;
}

export type ConvocatoriaState = 'open' | 'full' | 'closed';

export function slotsLeft(convocatoria: Convocatoria): number {
  return Math.max(0, convocatoria.slots - convocatoria.participants.length);
}

export function convocatoriaState(
  convocatoria: Convocatoria,
  now: Date = new Date(),
): ConvocatoriaState {
  const startsAt = new Date(convocatoria.startsAt).getTime();
  if (!Number.isFinite(startsAt) || startsAt <= now.getTime()) return 'closed';
  if (slotsLeft(convocatoria) === 0) return 'full';
  return 'open';
}

export function convocatoriaStateLabel(state: ConvocatoriaState): string {
  if (state === 'full') return 'Cupos completos';
  if (state === 'closed') return 'Cerrada';
  return 'Abierta';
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

/** Comprueba si un jugador puede unirse; el organizador no se cuenta. */
export function canJoin(
  convocatoria: Convocatoria,
  userId: string,
  now: Date = new Date(),
): JoinResult {
  if (convocatoria.createdByUserId === userId) {
    return { ok: false, reason: 'OWNER' };
  }
  if (convocatoria.participants.includes(userId)) {
    return { ok: false, reason: 'ALREADY_JOINED' };
  }
  const state = convocatoriaState(convocatoria, now);
  if (state === 'closed') return { ok: false, reason: 'CLOSED' };
  if (state === 'full') return { ok: false, reason: 'FULL' };
  return { ok: true };
}

export interface ConvocatoriaDraft {
  description: string;
  slots: number | '';
}

export function validateConvocatoriaDraft(draft: ConvocatoriaDraft): FieldErrors {
  const errors: FieldErrors = {};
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

export function formatConvocatoriaDate(
  startsAt: string,
  timeZone = 'America/Bogota',
): string {
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(date);
}
