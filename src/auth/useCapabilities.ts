import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../api/client';
import {
  capabilityKeys,
  fetchCapabilities,
  hasCapability as contextHasCapability,
  type CapabilityCode,
  type CapabilityContext,
} from '../api/capabilities';
import { useAuth } from './AuthProvider';
import { authzGuardEnabled } from './guardMode';
import { capabilitiesFixture } from './capabilitiesFixture';

/**
 * Capacidades del plan para una sede: la única fuente que comparten el panel y
 * las acciones de dueño de las pantallas públicas.
 *
 * Con el guard apagado no hay red: se usa el fixture, igual que
 * `usePermissions`. Con `strict` se consulta `/establishments/:id/capabilities`
 * en cada montaje porque la API marca la respuesta `no-store`. Sin sede no hay
 * plan y la lista queda vacía: no se inventan capacidades globales. Un error
 * —también el de un refetch posterior a datos buenos— deja el contexto en
 * `null`: no se concede el plan desde la caché y el reintento es explícito.
 *
 * `hasCapability` y `requireCapability` son el mismo predicado: el portal
 * pregunta por capacidad, nunca compara un nombre de plan.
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

  const context = useMemo<CapabilityContext | null>(() => {
    if (!enabled || !establishmentId) return null;
    if (!strict) return capabilitiesFixture(establishmentId);
    /**
     * Un refetch fallido conserva los datos anteriores en la caché de React
     * Query. Mostrarlos sería conceder el plan que la API acaba de rechazar,
     * así que mientras haya error no hay contexto verificado: las pantallas
     * caen en `unverified` y el `refetch` sigue disponible para reintentar.
     */
    if (query.error) return null;
    return query.data ?? null;
  }, [enabled, strict, query.data, query.error, establishmentId]);

  const capabilities = useMemo(
    () => context?.capabilities ?? [],
    [context],
  );

  const hasCapability = useCallback(
    (code: CapabilityCode) => contextHasCapability(context, code),
    [context],
  );

  return {
    /** Contexto crudo del contrato: permisos, capacidades y plan de la sede. */
    context,
    /** Alias del contexto para las pantallas que ya lo llamaban `snapshot`. */
    snapshot: context,
    capabilities,
    hasCapability,
    requireCapability: hasCapability,
    /**
     * El endpoint de capacidades no existe (404). Es una ausencia comprobada
     * del contrato, no un fallo transitorio: en modo estricto el panel no puede
     * verificar el plan, así que no habilita la pantalla ni sus opciones.
     */
    contractMissing:
      enabled &&
      strict &&
      query.error instanceof ApiError &&
      query.error.status === 404,
    /**
     * No hay decisión de plan verificable: el contrato no se pudo leer (404 del
     * endpoint o un fallo transitorio 5xx). En modo estricto una capacidad no
     * acreditada no habilita la pantalla ni sus controles, y el error es
     * recuperable con `refetch`.
     */
    unverified: enabled && strict && query.error !== null,
    isLoading:
      enabled && strict && hasVenue && status === 'authenticated'
        ? query.isPending
        : false,
    error: enabled && strict ? query.error : null,
    refetch: query.refetch,
  };
}
