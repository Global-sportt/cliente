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
