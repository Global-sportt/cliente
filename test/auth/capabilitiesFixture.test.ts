import { venueIds } from './mocks/capabilitiesFixture.mock';
import { describe, expect, it } from 'vitest';
import { capabilitiesFixture } from '../../src/auth/capabilitiesFixture';

describe('capabilitiesFixture', () => {
  it('no inventa capacidades sin sede', () => {
    // Sin sede no se inventa un plan: el contrato usa `null`, no `undefined`.
    expect(capabilitiesFixture()).toBeNull();
    expect(capabilitiesFixture(venueIds.empty)).toBeNull();
  });

  it('reproduce el contrato de capabilities para la sede pedida', () => {
    expect(capabilitiesFixture(venueIds.active)).toEqual({
      establishmentId: 'e1',
      plan: { id: 'premium', name: 'Premium' },
      // La API manda permisos y capacidades en listas distintas: la fixture
      // reproduce la forma completa del contexto.
      permissions: {},
      capabilities: ['eventos.gestionar', 'noticias.crear', 'convocatorias.lanzar'],
    });
  });
});
