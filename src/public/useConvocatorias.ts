import { useInfiniteQuery } from '@tanstack/react-query';
import {
  CALLS_LIST_MAX_LIMIT,
  callKeys,
  fetchCalls,
} from '../api/calls';
import { shouldRetry } from '../api/client';
import type { Convocatoria } from './convocatorias';

/**
 * Convocatorias abiertas (`GET /calls`).
 *
 * Requiere sesión y `call:read`. Sin datos, el vacío lo pinta la pantalla; no
 * hay convocatorias de ejemplo. La lista está paginada por cursor, así que se
 * pide la página máxima y se ofrece "Cargar más" si queda alguna.
 */
export function useConvocatorias(enabled = true): {
  ready: boolean;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  items: Convocatoria[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  refetch: () => void;
} {
  const query = useInfiniteQuery({
    queryKey: callKeys.list(),
    queryFn: ({ pageParam }) =>
      fetchCalls({ limit: CALLS_LIST_MAX_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.hasMore && last.nextCursor ? last.nextCursor : undefined,
    enabled,
    retry: shouldRetry,
  });

  return {
    ready: enabled && query.isSuccess,
    isPending: enabled && query.isPending,
    isError: enabled && query.isError,
    error: query.error,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    hasNextPage: enabled && Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => void query.fetchNextPage(),
    refetch: () => void query.refetch(),
  };
}
