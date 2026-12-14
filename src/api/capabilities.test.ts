/** @vitest-environment node */
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './client';
import {
  fetchCapabilities,
  hasCapability,
  normalizeCapabilityContext,
} from './capabilities';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

const context = {
  establishmentId: 'est-1',
  plan: { id: 'basic', name: 'Básico' },
  permissions: {
    'establishment:read': 'establishment',
    'convocatorias:create': 'own',
    'clave:invalida': 'global',
  },
  capabilities: ['eventos.gestionar', 'noticias.crear', 'noticias.crear', 7],
};

describe('capacidades del plan', () => {
  it('normaliza la proyección y deduplica capacidades', () => {
    const normalized = normalizeCapabilityContext(context as never);

    expect(normalized.plan).toEqual({ id: 'basic', name: 'Básico' });
    expect(normalized.capabilities).toEqual([
      'eventos.gestionar',
      'noticias.crear',
    ]);
    expect(normalized.permissions).toEqual({
      'establishment:read': 'establishment',
      'convocatorias:create': 'own',
    });
    expect(hasCapability(normalized, 'noticias.crear')).toBe(true);
    expect(hasCapability(normalized, 'convocatorias.lanzar')).toBe(false);
  });

  it('rechaza una respuesta sin establishmentId o capabilities', () => {
    expect(() => normalizeCapabilityContext({ capabilities: [] } as never)).toThrow(
      ApiError,
    );
    expect(() =>
      normalizeCapabilityContext({ establishmentId: 'est-1' } as never),
    ).toThrow(/contrato de capacidades inválido/);
  });

  it('consulta el endpoint de la sede con el cliente real', async () => {
    transport = installTransport(() => ({ status: 200, data: context }));

    const result = await fetchCapabilities('est-1');

    expect(result.establishmentId).toBe('est-1');
    expect(transport.requests[0]?.url).toBe('/establishments/est-1/capabilities');
  });

  it('rechaza capacidades de otra sede', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: { ...context, establishmentId: 'est-2' },
    }));

    await expect(fetchCapabilities('est-1')).rejects.toThrow(/otra sede/);
  });
});
