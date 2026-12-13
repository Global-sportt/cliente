export type AuthzGuardMode = 'off' | 'strict';

/**
 * Modo del guard de autorización.
 *
 * En producción el portal exige el mapa real de permisos y capacidades de la
 * API: una build sin `VITE_AUTHZ_GUARD` —o con `VITE_AUTHZ_GUARD=off`— no debe
 * caer en las fixtures de demostración. Esa variable solo puede reforzar la
 * comprobación (`strict`); en producción nunca la desactiva. En desarrollo se
 * mantiene `off` para navegar sin API y la variable permite forzar el modo
 * estricto.
 */
export function resolveAuthzGuardMode(
  flag: string | undefined,
  isProduction: boolean,
): AuthzGuardMode {
  if (isProduction) return 'strict';
  if (flag === 'strict') return 'strict';
  return 'off';
}

export const AUTHZ_GUARD_MODE: AuthzGuardMode = resolveAuthzGuardMode(
  import.meta.env.VITE_AUTHZ_GUARD,
  import.meta.env.PROD,
);

export const authzGuardEnabled = AUTHZ_GUARD_MODE === 'strict';
