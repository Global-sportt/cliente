import type {
  CapabilityCode,
  CapabilitiesSnapshot,
} from '../api/capabilities';

/** Plan de la fixture de desarrollo: dueño con básico/premium. */
const FIXTURE_CAPABILITIES: CapabilityCode[] = [
  'eventos.gestionar',
  'noticias.crear',
  'convocatorias.lanzar',
];

/**
 * Contrato congelado para desarrollar sin API (`VITE_AUTHZ_GUARD=off`).
 * Reproduce `GET /establishments/:id/capabilities` para que las pantallas que
 * declaran una capacidad se puedan navegar como un dueño con plan básico.
 */
export function capabilitiesFixture(
  establishmentId?: string,
): CapabilitiesSnapshot | undefined {
  if (!establishmentId) return undefined;

  return {
    establishmentId,
    plan: { id: 'fixture-basic', name: 'Fixture' },
    capabilities: FIXTURE_CAPABILITIES,
  };
}
