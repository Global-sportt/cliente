import { useCallback, useRef, useState, type SetStateAction } from 'react';

/**
 * Cada edición o reinicio del formulario invalida las respuestas pendientes,
 * incluso si se vuelve a la misma sede y se escriben los mismos valores.
 */
export function useDraftState<T>(initial: () => T) {
  const [draft, update] = useState<T>(initial);
  const revision = useRef(0);
  const setDraft = useCallback((next: SetStateAction<T>) => {
    revision.current += 1;
    update(next);
  }, []);
  return [draft, setDraft, revision] as const;
}
