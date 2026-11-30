import type { PermissionScope, PermissionsSnapshot } from '../api/permissions';

/**
 * Contrato congelado para desarrollar sin API (`VITE_AUTHZ_GUARD=off`).
 *
 * Reproduce los 20 códigos vigentes en `develop` con el alcance que un dueño
 * recibe. Cuando el back mergee #34/#33/#18 se suman los cuatro códigos
 * nuevos a este mapa.
 */
const FIXTURE_SCOPES: Record<string, PermissionScope> = {
  'establishment:read': 'establishment',
  'establishment:create': 'platform',
  'establishment:update': 'establishment',
  'establishment:suspend': 'platform',
  'membership:read': 'establishment',
  'membership:manage': 'establishment',
  'space:read': 'establishment',
  'space:create': 'establishment',
  'space:update': 'establishment',
  'space:delete': 'establishment',
  'schedule:read': 'establishment',
  'schedule:manage': 'establishment',
  'price:read': 'establishment',
  'price:manage': 'establishment',
  'booking:read': 'establishment',
  'booking:create': 'establishment',
  'booking:cancel': 'establishment',
  'booking:manage': 'establishment',
  'report:read': 'establishment',
  'day:close': 'establishment',
};

/** Instantánea con la forma exacta del endpoint, atada a la sede pedida. */
export function permissionsFixture(
  establishmentId?: string,
): PermissionsSnapshot {
  return {
    version: 'fixture-1',
    establishmentId: establishmentId ?? null,
    membershipStatus: establishmentId ? 'active' : null,
    permissions: FIXTURE_SCOPES,
  };
}
