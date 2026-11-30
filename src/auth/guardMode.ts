export type AuthzGuardMode = 'off' | 'strict';

/**
 * `off` (por defecto) mantiene el portal navegable sin API mientras
 * `/auth/me/permissions` no esté en `develop`; el guard solo exige sesión y las
 * pantallas usan el fixture. `strict` aplica el mapa real de la API.
 */
export const AUTHZ_GUARD_MODE: AuthzGuardMode =
  import.meta.env.VITE_AUTHZ_GUARD === 'strict' ? 'strict' : 'off';

export const authzGuardEnabled = AUTHZ_GUARD_MODE === 'strict';
