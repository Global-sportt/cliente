export type AuthzGuardMode = 'off' | 'strict';

const requested = import.meta.env.VITE_AUTHZ_GUARD;

/**
 * En desarrollo el portal sigue navegable sin API (fixture) para no bloquear
 * la UI mientras se levanta el backend; `VITE_AUTHZ_GUARD` permite forzar
 * cualquiera de los dos modos. En una compilación de producción el guard es
 * estricto por defecto: sin clave o capacidad no se monta la pantalla.
 */
export const AUTHZ_GUARD_MODE: AuthzGuardMode =
  requested === 'off' || requested === 'strict'
    ? requested
    : import.meta.env.DEV
      ? 'off'
      : 'strict';

export const authzGuardEnabled = AUTHZ_GUARD_MODE === 'strict';
