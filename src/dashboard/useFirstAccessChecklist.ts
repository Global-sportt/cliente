import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  establishmentKeys,
  fetchEstablishment,
  fetchSpaces,
} from '../api/establishments';
import {
  buildFirstAccessChecklist,
  completedCount,
  dismissFirstAccess,
  firstAccessDismissKey,
  isFirstAccessDismissed,
  restoreFirstAccess,
  visibleSteps,
} from './firstAccessChecklist';

/**
 * Suscripción mínima al `localStorage` para que «Omitir» y «Mostrar de nuevo»
 * se reflejen al instante en la misma pestaña (el evento `storage` solo llega a
 * las demás).
 */
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Checklist de primer acceso de la sede activa.
 *
 * Se alimenta de la API real (`GET /establishments/:id` y
 * `GET /establishments/:id/spaces`); sin datos no inventa pasos cumplidos. El
 * descarte se persiste por sede en `localStorage`.
 */
export function useFirstAccessChecklist(establishmentId: string | null) {
  const detail = useQuery({
    queryKey: establishmentKeys.detail(establishmentId ?? 'none'),
    queryFn: () => fetchEstablishment(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const spaces = useQuery({
    queryKey: establishmentKeys.spaces(establishmentId ?? 'none'),
    queryFn: () => fetchSpaces(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const dismissed = useSyncExternalStore(
    subscribe,
    () => (establishmentId ? isFirstAccessDismissed(establishmentId) : true),
    () => true,
  );

  const allSteps = useMemo(
    () =>
      establishmentId
        ? buildFirstAccessChecklist({
            establishmentId,
            establishment: detail.data,
            spaces: spaces.data ?? [],
          })
        : [],
    [detail.data, establishmentId, spaces.data],
  );

  const steps = useMemo(() => visibleSteps(allSteps), [allSteps]);
  const done = completedCount(steps);

  const dismiss = useCallback(() => {
    if (!establishmentId) return;
    dismissFirstAccess(establishmentId);
    emit();
  }, [establishmentId]);

  const restore = useCallback(() => {
    if (!establishmentId) return;
    restoreFirstAccess(establishmentId);
    emit();
  }, [establishmentId]);

  return {
    steps,
    done,
    total: steps.length,
    establishmentId,
    queryKey: establishmentId ? firstAccessDismissKey(establishmentId) : null,
    pending: detail.isPending || spaces.isPending,
    failed: detail.isError || spaces.isError,
    dismissed,
    dismiss,
    restore,
  };
}
