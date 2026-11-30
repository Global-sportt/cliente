import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  establishmentKeys,
  fetchMyEstablishments,
} from '../api/establishments';
import { useAuth } from './AuthProvider';

/**
 * Membresías del usuario para pintar nombres y selectores de sede.
 *
 * No concede permisos: el acceso lo decide `/auth/me/permissions` y la API.
 */
export function useMemberships(establishmentId?: string) {
  const { status } = useAuth();
  const query = useQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    enabled: status === 'authenticated',
    retry: shouldRetry,
  });

  const memberships = query.data ?? [];

  return {
    memberships: establishmentId
      ? memberships.filter((membership) => membership.id === establishmentId)
      : memberships,
    isLoading: status === 'authenticated' && query.isPending,
    error: query.error,
    refetch: query.refetch,
  };
}
