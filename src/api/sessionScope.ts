import { ApiError, currentSessionVersion } from './client';

/**
 * Identidad de la sesión que inició una operación de varios pasos.
 *
 * El cliente del portal ya impide reenviar una petición bajo otra sesión, pero
 * hay flujos que no pasan por él: la subida firmada (`presign` + PUT a la URL
 * del objeto) y los encadenados de varias escrituras. En esos casos cada paso
 * tardío comprueba que la sesión sigue siendo la misma antes de ejecutarse.
 *
 * La marca es la versión global (`currentSessionVersion`), no el id del
 * usuario: cerrar sesión y volver a entrar con la misma cuenta también debe
 * abortar los pasos que quedaron en vuelo, incluso si el componente ya se
 * desmontó. El id no cambia en ese escenario y dejaría pasar la escritura.
 */
export type SessionScope = number;

/** Versión de la sesión vigente, para atar una operación de varios pasos. */
export function currentSessionScope(): SessionScope {
  return currentSessionVersion();
}

/**
 * Aborta con `SESSION_CHANGED` si la sesión vigente ya no es la que empezó la
 * operación. El código es el mismo que emite el cliente HTTP, así que el copy
 * de sesión vencida del portal también cubre estos pasos.
 */
export function assertSessionScope(startedBy: SessionScope): void {
  if (startedBy !== currentSessionVersion()) {
    throw new ApiError(401, {
      status: 401,
      code: 'SESSION_CHANGED',
      message: 'La sesión cambió durante la operación.',
    });
  }
}
