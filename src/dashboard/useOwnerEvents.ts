import { useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  createEvent,
  ensureOwnerEvents,
  isOwnerEventsSeeded,
  listEvents,
  ownerEventsVersion,
  removeEvent,
  subscribeOwnerEvents,
} from '../mocks/ownerEventsStore';

/**
 * Eventos de agenda de la sede activa.
 *
 * MOCK: la API todavía no expone eventos; la fuente es `ownerEventsStore`
 * (localStorage). La firma es la que tendrá el hook real cuando exista el
 * endpoint.
 */
export function useOwnerEvents(establishmentId: string | null, today: string | null) {
  const version = useSyncExternalStore(
    subscribeOwnerEvents,
    ownerEventsVersion,
    ownerEventsVersion,
  );

  useEffect(() => {
    if (!establishmentId) return;
    ensureOwnerEvents(establishmentId, today ?? new Date().toISOString().slice(0, 10));
  }, [establishmentId, today]);

  return useMemo(
    () => ({
      ready: establishmentId ? isOwnerEventsSeeded(establishmentId) : false,
      events: establishmentId ? listEvents(establishmentId) : [],
      createEvent,
      removeEvent,
    }),
    [establishmentId, version],
  );
}
