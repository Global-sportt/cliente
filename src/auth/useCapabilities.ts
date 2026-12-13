import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  capabilityKeys,
  fetchCapabilities,
  type CapabilityCode,
  type CapabilitiesSnapshot,
} from '../api/capabilities';
import { shouldRetry } from '../api/client';
import { useAuth } from './AuthProvider';
import { capabilitiesFixture } from './capabilitiesFixture';
import { authzGuardEnabled } from './guardMode';

/**
 * Capacidades del plan de la sede activa.
 *
 * Con el guard apagado (solo desarrollo) se usa la fixture; con el guard
 * encendido la lista viene de `/establishments/:id/capabilities`. Las
 * capacidades nunca se derivan de un nombre de plan en el front.
 */
export function useCapabilities(establishmentId?: string, enabled = true) {
  const { status } = useAuth();
  const strict = authzGuardEnabled;
  const hasVenue = Boolean(establishmentId);

  const query = useQuery<CapabilitiesSnapshot>({
    queryKey: capabilityKeys.forEstablishment(establishmentId),
    queryFn: () => fetchCapabilities(establishmentId!),
    enabled: enabled && strict && status === 'authenticated' && hasVenue,
    retry: shouldRetry,
    staleTime: 0,
  });

  const snapshot = useMemo(
    () => (enabled && strict ? query.data : enabled ? capabilitiesFixture(establishmentId) : undefined),
    [enabled, strict, query.data, establishmentId],
  );

  const capabilities = useMemo<ReadonlySet<string>>(
    () => new Set(snapshot?.capabilities ?? []),
    [snapshot],
  );

  const hasCapability = useCallback(
    (code: CapabilityCode) => capabilities.has(code),
    [capabilities],
  );

  return {
    snapshot,
    capabilities,
    hasCapability,
    isLoading:
      enabled && strict && hasVenue && status === 'authenticated' && query.isPending,
    error: enabled && strict ? query.error : null,
    refetch: query.refetch,
  };
}
