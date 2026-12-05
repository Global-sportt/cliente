import { useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  ensureOwnerContent,
  isOwnerContentSeeded,
  listNews,
  listPromoCodes,
  listPromotions,
  ownerContentVersion,
  subscribeOwnerContent,
} from '../mocks/ownerContentStore';

/**
 * Contenido del dueño para la sede activa.
 *
 * MOCK: mientras la API no exponga noticias, promociones y códigos, la fuente
 * es `ownerContentStore` (localStorage). La firma del hook es la que debería
 * tener el hook real cuando existan los endpoints.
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
        news: [],
        promotions: [],
        codes: [],
      };
    }

    return {
      ready: isOwnerContentSeeded(establishmentId),
      news: listNews(establishmentId),
      promotions: listPromotions(establishmentId),
      codes: listPromoCodes(establishmentId),
    };
    // `version` cambia en cada escritura del store y refresca las listas.
  }, [establishmentId, version]);
}
