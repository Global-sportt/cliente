import { ApiError } from '../api/client';

/**
 * Cierre del día con turnos abiertos.
 *
 * La API responde 409 `DAY_HAS_OPEN_SHIFTS` cuando quedan turnos abiertos y la
 * petición no trae `overrideOpenShifts`. Cerrar de todos modos es una decisión
 * explícita de dueño/plataforma (`establishment:update`), así que la vista no
 * reintenta sola ni manda el override por defecto.
 */
export function isOpenShiftsConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.code === 'DAY_HAS_OPEN_SHIFTS';
}

export const OPEN_SHIFTS_CONFLICT_COPY =
  'El día todavía tiene turnos abiertos. Un administrador debe cerrarlos o el dueño puede cerrar el día de todos modos.';

/** Solo dueño/plataforma pueden forzar el cierre con turnos abiertos. */
export function canOverrideOpenShifts(options: {
  hasUpdatePermission: boolean;
}): boolean {
  return options.hasUpdatePermission;
}
