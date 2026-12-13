import { describe, expect, it } from 'vitest';
import { capabilitiesFixture } from './capabilitiesFixture';

describe('capabilitiesFixture', () => {
  it('no inventa capacidades sin sede', () => {
    expect(capabilitiesFixture()).toBeUndefined();
    expect(capabilitiesFixture('')).toBeUndefined();
  });

  it('reproduce el contrato de capabilities para la sede pedida', () => {
    expect(capabilitiesFixture('e1')).toEqual({
      establishmentId: 'e1',
      plan: { id: 'fixture-basic', name: 'Fixture' },
      capabilities: ['eventos.gestionar', 'noticias.crear', 'convocatorias.lanzar'],
    });
  });
});
