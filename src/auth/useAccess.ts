import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  establishmentKeys,
  fetchMyEstablishments,
} from '../api/establishments';
import { useAuth } from './AuthProvider';
import {
  BASELINE_PERMISSIONS,
  permissionsForGroups,
  type PermissionCode,
} from './permissions';

/**
 * Permisos efectivos para la UI.
 *
 * La API no devuelve todavía un mapa de permisos en la sesión, así que se
 * reconstruye con la misma matriz que usan los grupos de seguridad de la API:
 * el grupo global `player` (todo registro lo recibe) más los grupos de la
 * membresía activa del establecimiento de la ruta. La API sigue decidiendo.
 */
export function useAccess(establishmentId?: string) {
  const { status } = useAuth();
  const query = useQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    enabled: status === 'authenticated',
    retry: shouldRetry,
  });

  const permissions = useMemo(() => {
    const granted = new Set<PermissionCode>(BASELINE_PERMISSIONS);
    const memberships = (query.data ?? []).filter(
      (membership) =>
        membership.status === 'active' &&
        (!establishmentId || membership.id === establishmentId),
    );

    for (const membership of memberships) {
      for (const permission of permissionsForGroups(membership.groups)) {
        granted.add(permission);
      }
    }

    return granted;
  }, [query.data, establishmentId]);

  return {
    memberships: query.data ?? [],
    isLoading: status === 'authenticated' && query.isPending,
    error: query.error,
    permissions,
    can: (required: PermissionCode) => permissions.has(required),
    refetch: query.refetch,
  };
}
