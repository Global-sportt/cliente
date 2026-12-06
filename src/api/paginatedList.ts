export interface PaginatedSlice {
  hasMore: boolean;
  nextCursor: string | null;
}

/** Evita consumir un listado incompleto cuando la API marca hasMore sin cursor. */
export function assertPaginatedContinuation(page: PaginatedSlice): void {
  if (page.hasMore && !page.nextCursor) {
    throw new Error(
      'La API indicó más resultados pero no devolvió cursor; no se puede completar la consulta.',
    );
  }
}