import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../api/client';
import {
  fetchPublicNews,
  fetchPublicNewsItem,
  NEWS_LIST_DEFAULT_LIMIT,
  newsKeys,
  type NewsItem,
} from '../api/news';

/**
 * Noticias publicadas y visibles en el portal (`GET /public/news`).
 *
 * Solo trae lo que el API sirve como publicado; si no hay nada, la lista
 * viene vacía y la pantalla muestra su vacío honesto. No hay siembra local.
 * El feed está paginado por cursor, así que la pantalla ofrece "Cargar más"
 * cuando el servidor anuncia `hasMore`.
 */
export function usePublicNews(): {
  ready: boolean;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  items: NewsItem[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  refetch: () => void;
} {
  const query = useInfiniteQuery({
    queryKey: newsKeys.publicList(),
    queryFn: ({ pageParam }) =>
      fetchPublicNews({ limit: NEWS_LIST_DEFAULT_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.hasMore && last.nextCursor ? last.nextCursor : undefined,
    retry: shouldRetry,
  });

  return {
    ready: query.isSuccess,
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => void query.fetchNextPage(),
    refetch: () => void query.refetch(),
  };
}

export function usePublicNewsItem(newsId: string | undefined): {
  item: NewsItem | null;
  isPending: boolean;
  isError: boolean;
  /** 400/404: la noticia no existe, no es visible o el id no es válido. */
  notFound: boolean;
  error: unknown;
  refetch: () => void;
} {
  const query = useQuery({
    queryKey: newsKeys.publicItem(newsId ?? ''),
    queryFn: () => fetchPublicNewsItem(newsId!),
    enabled: Boolean(newsId),
    retry: shouldRetry,
  });

  return {
    item: query.data ?? null,
    isPending: Boolean(newsId) && query.isPending,
    isError: Boolean(newsId) && query.isError,
    notFound:
      query.error instanceof ApiError &&
      (query.error.status === 404 || query.error.status === 400),
    error: query.error,
    refetch: () => void query.refetch(),
  };
}
