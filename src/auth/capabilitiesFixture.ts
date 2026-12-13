import type { CapabilityContext } from '../api/capabilities';

/**
 * Contrato congelado de capacidades para desarrollar sin API
 * (`VITE_AUTHZ_GUARD=off`). Reproduce el plan Premium del seed de
 * `api-cu-planes` para que la demo pueda mostrar todas las acciones; las
 * pruebas apagan capacidades concretas para verificar que la UI las oculta.
 */
export function capabilitiesFixture(
  establishmentId?: string,
): CapabilityContext | undefined {
  if (!establishmentId) return undefined;

  return {
    establishmentId,
    plan: { id: 'premium', name: 'Premium' },
    permissions: {},
    capabilities: ['eventos.gestionar', 'noticias.crear', 'convocatorias.lanzar'],
  };
}
