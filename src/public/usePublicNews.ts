import { useSyncExternalStore } from 'react';
import {
  findPublicNews,
  listPublicNews,
  ownerContentVersion,
  subscribeOwnerContent,
} from '../mocks/ownerContentStore';
import type { NewsItem } from '../mocks/ownerContent';

/**
 * Noticias publicadas y visibles en el portal.
 *
 * Solo cuenta lo que el dueño publicó: las noticias de demostración del panel
 * (`demo: true`) y las vencidas o inactivas no llegan aquí. Si no hay nada, la
 * lista viene vacía y la pantalla muestra su vacío honesto.
 */
export function usePublicNews(): {
  ready: boolean;
  items: NewsItem[];
} {
  const version = useSyncExternalStore(
    subscribeOwnerContent,
    ownerContentVersion,
    ownerContentVersion,
  );

  return {
    ready: true,
    // `version` cambia en cada escritura del store y refresca la lista.
    items: version >= 0 ? listPublicNews() : [],
  };
}

export function usePublicNewsItem(newsId: string | undefined): {
  ready: boolean;
  item: NewsItem | null;
} {
  const version = useSyncExternalStore(
    subscribeOwnerContent,
    ownerContentVersion,
    ownerContentVersion,
  );

  return {
    ready: true,
    item: newsId && version >= 0 ? findPublicNews(newsId) : null,
  };
}
