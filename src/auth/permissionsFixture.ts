import type { PermissionScope, PermissionsSnapshot } from '../api/permissions';

/**
 * Contrato congelado para desarrollar sin API (`VITE_AUTHZ_GUARD=off`).
 *
 * Reproduce los códigos que consumen las pantallas del portal con el alcance
 * que recibe un dueño. Se mantiene alineado con el catálogo de `api/develop`
 * para las claves que el front evalúa.
 */
const FIXTURE_SCOPES: Record<string, PermissionScope> = {
  'establishment:read': 'establishment',
  'establishment:create': 'platform',
  'establishment:update': 'establishment',
  'establishment:transfer-key': 'establishment',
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
  'booking:confirm': 'establishment',
  'booking:manage': 'establishment',
  'payment:read': 'establishment',
  'credit:read': 'establishment',
  'credit:manage': 'establishment',
  'report:read': 'establishment',
  'day:close': 'establishment',
  'eventos:read': 'establishment',
  'eventos:register': 'establishment',
  'eventos:create': 'establishment',
  'eventos:manage': 'establishment',
  // Publicaciones: claves reales de Cerbos en api-cu-planes (news/call).
  'news:read': 'establishment',
  'news:create': 'establishment',
  'call:create': 'own',
  'call:read': 'own',
  'call:join': 'own',
  'shift:read': 'establishment',
  'shift:open': 'establishment',
  'shift:close': 'establishment',
  'shift:reopen': 'establishment',
  'shift:reassign': 'establishment',
};

/** Instantánea con la forma exacta del endpoint, atada a la sede pedida. */
export function permissionsFixture(
  establishmentId?: string,
): PermissionsSnapshot {
  return {
    version: 'fixture-1',
    establishmentId: establishmentId ?? null,
    role: establishmentId ? 'owner' : 'player',
    membershipStatus: establishmentId ? 'active' : null,
    isPlatformAdmin: false,
    permissions: {
      ...FIXTURE_SCOPES,
      // Cliente: hilo propio. Administrador: bandeja de la sede.
      'chat:read': establishmentId ? 'establishment' : 'own',
      'chat:send': establishmentId ? 'establishment' : 'own',
    },
  };
}
