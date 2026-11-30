import { rememberPermissions } from './permissionsCache';
import { ApiError, request } from './client';
import type { MembershipStatus } from './establishments';

/** Alcance con el que la API concede una clave. */
export type PermissionScope = 'own' | 'establishment' | 'platform';

/**
 * Respuesta de `GET /auth/me/permissions`.
 *
 * `version` cambia cuando cambian las concesiones del usuario y forma parte de
 * la clave de la caché en memoria. `establishmentId` identifica la sede de la
 * instantánea: el front nunca la reutiliza para otra sede.
 */
export interface PermissionsSnapshot {
  version: string;
  establishmentId: string | null;
  membershipStatus: MembershipStatus | null;
  permissions: Record<string, PermissionScope>;
}

const VALID_SCOPES: ReadonlySet<string> = new Set([
  'own',
  'establishment',
  'platform',
]);

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

function normalize(data: PermissionsSnapshot): PermissionsSnapshot {
  if (
    !data ||
    typeof data !== 'object' ||
    typeof data.version !== 'string' ||
    !data.permissions ||
    typeof data.permissions !== 'object'
  ) {
    throw contractError(
      'PERMISSIONS_CONTRACT_INVALID',
      'La API devolvió un contrato de permisos inválido.',
    );
  }

  const permissions: Record<string, PermissionScope> = {};
  for (const [code, scope] of Object.entries(data.permissions)) {
    if (VALID_SCOPES.has(scope)) permissions[code] = scope;
  }

  return {
    version: data.version,
    establishmentId: data.establishmentId ?? null,
    membershipStatus: data.membershipStatus ?? null,
    permissions,
  };
}

export const permissionsKeys = {
  forEstablishment: (establishmentId?: string) =>
    ['me', 'permissions', establishmentId ?? null] as const,
};

/**
 * `GET /auth/me/permissions` con el mismo cliente Axios del portal.
 *
 * El `establishmentId` es opcional; sin él la API devuelve la instantánea de
 * la sesión. La respuesta se guarda en memoria por sede y versión.
 */
export async function fetchPermissions(
  establishmentId?: string,
): Promise<PermissionsSnapshot> {
  const query = establishmentId
    ? `?${new URLSearchParams({ establishmentId }).toString()}`
    : '';
  const snapshot = normalize(
    await request<PermissionsSnapshot>(`/auth/me/permissions${query}`),
  );

  if (establishmentId && snapshot.establishmentId !== establishmentId) {
    throw contractError(
      'PERMISSIONS_VENUE_MISMATCH',
      'La API devolvió permisos de otra sede.',
    );
  }

  return rememberPermissions(snapshot);
}
