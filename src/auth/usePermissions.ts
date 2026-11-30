import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import type { MembershipStatus } from '../api/establishments';
import {
  fetchPermissions,
  permissionsKeys,
  type PermissionScope,
  type PermissionsSnapshot,
} from '../api/permissions';
import { useAuth } from './AuthProvider';
import { authzGuardEnabled } from './guardMode';
import { hasPermission, type PermissionScopeRequirement } from './permissionScope';
import { readPermissionsCache } from '../api/permissionsCache';
import { permissionsFixture } from './permissionsFixture';

/**
 * Permisos efectivos de la sesión para una sede.
 *
 * Con el guard apagado no hay llamada de red: se usa el fixture, que es la
 * prueba del contrato mientras la API no expone el endpoint. Con `strict` la
 * instantánea viene de `/auth/me/permissions` y se revalida en cada montaje
 * (`staleTime: 0`), porque la API marca la respuesta `no-store`.
 */
export function usePermissions(establishmentId?: string) {
  const { status } = useAuth();
  const strict = authzGuardEnabled;

  const query = useQuery<PermissionsSnapshot>({
    queryKey: permissionsKeys.forEstablishment(establishmentId),
    queryFn: () => fetchPermissions(establishmentId),
    enabled: strict && status === 'authenticated',
    retry: shouldRetry,
    staleTime: 0,
    placeholderData: readPermissionsCache(establishmentId),
  });

  const snapshot = useMemo(
    () => (strict ? query.data : permissionsFixture(establishmentId)),
    [strict, query.data, establishmentId],
  );

  const permissions = useMemo<Record<string, PermissionScope>>(
    () => snapshot?.permissions ?? {},
    [snapshot],
  );

  const requirePermission = useCallback(
    (code: string, options: { scope?: PermissionScopeRequirement } = {}) =>
      hasPermission(permissions, code, options.scope ?? 'tenant'),
    [permissions],
  );

  const membershipStatus: MembershipStatus | null =
    snapshot?.membershipStatus ?? null;

  return {
    snapshot,
    permissions,
    membershipStatus,
    requirePermission,
    isLoading: strict && status === 'authenticated' && query.isPending,
    error: strict ? query.error : null,
    refetch: query.refetch,
  };
}
