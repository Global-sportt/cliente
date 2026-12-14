import { useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  ensureOwnerContent,
  isOwnerContentSeeded,
  listPromoCodes,
  listPromotions,
  ownerContentVersion,
  subscribeOwnerContent,
} from '../mocks/ownerContentStore';

/**
 * Contenido del dueño para la sede activa.
 *
 * MOCK: mientras la API no exponga promociones y códigos, la fuente es
 * `ownerContentStore` (localStorage). Las noticias ya no pasan por aquí: el
 * panel las pide a `GET /establishments/:id/news`.
 */
export function useOwnerContent(establishmentId: string | null) {
  const version = useSyncExternalStore(
    subscribeOwnerContent,
    ownerContentVersion,
    ownerContentVersion,
  );

  useEffect(() => {
    if (establishmentId) ensureOwnerContent(establishmentId);
  }, [establishmentId]);

  return useMemo(() => {
    if (!establishmentId) {
      return {
        ready: false,
        promotions: [],
        codes: [],
      };
    }

    return {
      ready: isOwnerContentSeeded(establishmentId),
      promotions: listPromotions(establishmentId),
      codes: listPromoCodes(establishmentId),
    };
    // `version` cambia en cada escritura del store y refresca las listas.
  }, [establishmentId, version]);
}
