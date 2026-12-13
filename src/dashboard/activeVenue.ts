import { useSyncExternalStore } from 'react';

/**
 * Sede activa del panel, compartida entre páginas y el selector del encabezado.
 *
 * Vive fuera de `useVenueData` para que las pantallas que solo necesitan la
 * sede (contenido, selector) no disparen las consultas de reservas, clientes ni
 * membresías.
 */
let activeEstablishmentId: string | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readActiveId(): string | null {
  return activeEstablishmentId;
}

export function selectEstablishment(establishmentId: string): void {
  activeEstablishmentId = establishmentId;
  listeners.forEach((listener) => listener());
}

export function useActiveEstablishmentId(): string | null {
  return useSyncExternalStore(subscribe, readActiveId, readActiveId);
}

/**
 * Sede que gobierna el panel: la elegida si sigue siendo una sede propia y,
 * si no, la primera. La usan el menú, las pantallas y los guardas de ruta para
 * que la capacidad del plan se evalúe siempre contra la misma sede.
 */
export function resolveActiveEstablishmentId(
  picked: string | null,
  venues: readonly { id: string }[],
): string | null {
  if (picked && venues.some((venue) => venue.id === picked)) return picked;
  return venues[0]?.id ?? null;
}
