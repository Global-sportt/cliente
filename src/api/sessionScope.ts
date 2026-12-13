import { ApiError } from './client';

/**
 * Identidad de la sesión que inició una operación de varios pasos.
 *
 * El cliente del portal ya impide reenviar una petición bajo otra sesión, pero
 * hay flujos que no pasan por él: la subida firmada (`presign` + PUT a la URL
 * del objeto) y los encadenados de varias escrituras. En esos casos cada paso
 * tardío comprueba que el usuario sigue siendo el mismo antes de ejecutarse, y
 * se aborta en vez de guardar el resultado bajo otra cuenta.
 */
export type SessionOwner = string | null;

/** Normaliza la identidad publicada por la sesión (`null` = sin sesión). */
export function sessionOwner(userId: string | null | undefined): SessionOwner {
  return userId ?? null;
}

/**
 * Aborta con `SESSION_CHANGED` si la sesión vigente ya no es la que empezó la
 * operación. El código es el mismo que emite el cliente HTTP, así que el copy
 * de sesión vencida del portal también cubre estos pasos.
 */
export function assertSessionOwner(
  startedBy: SessionOwner,
  currentUserId: string | null | undefined,
): void {
  if (startedBy !== sessionOwner(currentUserId)) {
    throw new ApiError(401, {
      status: 401,
      code: 'SESSION_CHANGED',
      message: 'La sesión cambió durante la operación.',
    });
  }
}
