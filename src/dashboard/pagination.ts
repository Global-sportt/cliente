export interface Page<T> {
  items: T[];
  page: number;
  pageCount: number;
  total: number;
  /** Índice 1-based del primer elemento visible (0 si la página está vacía). */
  from: number;
  /** Índice 1-based del último elemento visible. */
  to: number;
}

/**
 * Recorta una lista a la página pedida. La página se acota al rango válido
 * para que borrar el último elemento de la última página no deje la vista
 * vacía.
 */
export function paginate<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number,
): Page<T> {
  const size = Math.max(1, Math.floor(pageSize));
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), pageCount);
  const start = (page - 1) * size;
  const slice = items.slice(start, start + size);
  return {
    items: slice,
    page,
    pageCount,
    total,
    from: slice.length ? start + 1 : 0,
    to: start + slice.length,
  };
}
