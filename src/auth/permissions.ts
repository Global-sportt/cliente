/**
 * Espejo de solo lectura del catálogo de permisos de la API
 * (`src/common/authz/permissions.ts`) y de las concesiones de los grupos de
 * sistema.
 *
 * El portal lo usa únicamente para decidir qué pantalla montar; la API sigue
 * siendo la autoridad y responde 403 cuando corresponda. Si el catálogo o las
 * concesiones cambian en la API, este archivo debe cambiar en el mismo PR.
 */

export const PERMISSION_CODES = [
  'establishment:read',
  'establishment:create',
  'establishment:update',
  'establishment:suspend',
  'membership:read',
  'membership:manage',
  'space:read',
  'space:create',
  'space:update',
  'space:delete',
  'schedule:read',
  'schedule:manage',
  'price:read',
  'price:manage',
  'booking:read',
  'booking:create',
  'booking:cancel',
  'booking:manage',
  'report:read',
  'day:close',
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

const PLAYER_PERMISSIONS: readonly PermissionCode[] = [
  'booking:read',
  'booking:create',
  'booking:cancel',
];

const STAFF_PERMISSIONS: readonly PermissionCode[] = [
  ...PLAYER_PERMISSIONS,
  'establishment:read',
  'space:read',
  'schedule:read',
  'price:read',
  'booking:manage',
  'report:read',
  'day:close',
];

const OWNER_PERMISSIONS: readonly PermissionCode[] = [
  ...STAFF_PERMISSIONS,
  'establishment:update',
  'membership:read',
  'membership:manage',
  'space:create',
  'space:update',
  'space:delete',
  'schedule:manage',
  'price:manage',
];

const PLATFORM_ADMIN_PERMISSIONS: readonly PermissionCode[] = PERMISSION_CODES;

const GROUP_PERMISSIONS: Record<string, readonly PermissionCode[]> = {
  player: PLAYER_PERMISSIONS,
  staff: STAFF_PERMISSIONS,
  owner: OWNER_PERMISSIONS,
  'platform-admin': PLATFORM_ADMIN_PERMISSIONS,
};

/**
 * Todo registro asigna el grupo global `player`, por eso estas claves están
 * disponibles con solo tener sesión. Las demás se suman por membresía activa.
 */
export const BASELINE_PERMISSIONS: readonly PermissionCode[] = PLAYER_PERMISSIONS;

export function permissionsForGroups(
  groups: readonly string[],
): PermissionCode[] {
  const permissions = new Set<PermissionCode>();
  for (const group of groups) {
    for (const permission of GROUP_PERMISSIONS[group] ?? []) {
      permissions.add(permission);
    }
  }
  return [...permissions];
}

export function can(
  granted: ReadonlySet<PermissionCode>,
  required: PermissionCode,
): boolean {
  return granted.has(required);
}
