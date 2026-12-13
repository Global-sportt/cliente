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
 *
 * El portal de eventos heredó `snapshot`/`hasCapability` y publicaciones usa
 * `requireCapability`; los tres alias apuntan al mismo contexto normalizado
 * para que un único consumidor decida con la misma proyección.
 */
export function useCapabilities(establishmentId?: string | null, enabled = true) {
  const { status } = useAuth();
  const strict = authzGuardEnabled;
  const hasVenue = Boolean(establishmentId);

  const query = useQuery<CapabilityContext>({
    queryKey: capabilityKeys.forEstablishment(establishmentId),
    queryFn: () => fetchCapabilities(establishmentId!),
    enabled: enabled && strict && status === 'authenticated' && hasVenue,
    retry: shouldRetry,
    staleTime: 0,
  });

  const context = useMemo<CapabilityContext | undefined>(() => {
    if (!enabled || !establishmentId) return undefined;
    if (strict) return query.data;
    return capabilitiesFixture(establishmentId);
  }, [enabled, strict, query.data, establishmentId]);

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
    /** Alias del portal de eventos. */
    snapshot: context,
    capabilities,
    requireCapability,
    /** Alias del portal de eventos. */
    hasCapability: requireCapability,
    isLoading:
      enabled && strict && hasVenue && status === 'authenticated' && query.isPending,
    error: enabled && strict ? query.error : null,
    refetch: query.refetch,
  };
}
