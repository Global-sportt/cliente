import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  capabilityKeys,
  fetchCapabilities,
  hasCapability,
  type CapabilityCode,
  type CapabilityContext,
} from '../api/capabilities';
import { useAuth } from './AuthProvider';
import { authzGuardEnabled } from './guardMode';
import { capabilitiesFixture } from './capabilitiesFixture';

/**
 * Capacidades del plan para una sede.
 *
 * Con el guard apagado no hay red: se usa el fixture, igual que
 * `usePermissions`. Con `strict` se consulta `/establishments/:id/capabilities`
 * en cada montaje porque la API marca la respuesta `no-store`. Sin sede no hay
 * plan y la lista queda vacía: no se inventan capacidades globales.
 */
export function useCapabilities(establishmentId?: string | null) {
  const { status } = useAuth();
  const strict = authzGuardEnabled;

  const query = useQuery<CapabilityContext>({
    queryKey: capabilityKeys.forEstablishment(establishmentId),
    queryFn: () => fetchCapabilities(establishmentId!),
    enabled: strict && status === 'authenticated' && Boolean(establishmentId),
    retry: shouldRetry,
    staleTime: 0,
  });

  const context = useMemo<CapabilityContext | null>(() => {
    if (!establishmentId) return null;
    if (strict) return query.data ?? null;
    return capabilitiesFixture(establishmentId);
  }, [strict, query.data, establishmentId]);

  const capabilities = useMemo(
    () => context?.capabilities ?? [],
    [context],
  );

  const requireCapability = useCallback(
    (code: CapabilityCode) => hasCapability(context, code),
    [context],
  );

  return {
    context,
    capabilities,
    requireCapability,
    isLoading: strict && Boolean(establishmentId) && status === 'authenticated'
      ? query.isPending
      : false,
    error: strict ? query.error : null,
    refetch: query.refetch,
  };
}
