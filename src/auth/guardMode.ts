export type AuthzGuardMode = 'off' | 'strict';

/**
 * Modo del guard de autorización.
 *
 * En producción el portal exige el mapa real de permisos y capacidades de la
 * API: una build sin `VITE_AUTHZ_GUARD` no debe caer en las fixtures de
 * demostración. En desarrollo se mantiene `off` para navegar sin API, y la
 * variable permite forzar cualquiera de los dos modos en ambos entornos.
 */
export function resolveAuthzGuardMode(
  flag: string | undefined,
  isProduction: boolean,
): AuthzGuardMode {
  if (flag === 'off') return 'off';
  if (flag === 'strict') return 'strict';
  return isProduction ? 'strict' : 'off';
}

export const AUTHZ_GUARD_MODE: AuthzGuardMode = resolveAuthzGuardMode(
  import.meta.env.VITE_AUTHZ_GUARD,
  import.meta.env.PROD,
);

export const authzGuardEnabled = AUTHZ_GUARD_MODE === 'strict';
