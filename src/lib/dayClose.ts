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

/** Sede y fecha que viajan a `closeDay` / `reopenDay`. */
export interface DayCloseTarget {
  establishmentId: string;
  date: string;
}

/**
 * Destino del override tras un 409 de turnos abiertos.
 *
 * El conflicto pertenece a la petición que falló: se devuelve su sede y fecha
 * solo mientras la pantalla siga mostrando esa misma jornada. Si el dueño
 * cambió de sede o de día mientras la petición estaba en vuelo, no se ofrece el
 * override —cerraría otra jornada— ni se repite el aviso de la anterior.
 */
export function openShiftsConflictTarget(
  error: unknown,
  attempted: DayCloseTarget | undefined,
  current: DayCloseTarget | null,
): DayCloseTarget | null {
  if (!isOpenShiftsConflict(error) || !attempted || !current) return null;
  if (attempted.establishmentId !== current.establishmentId) return null;
  if (attempted.date !== current.date) return null;
  return attempted;
}
