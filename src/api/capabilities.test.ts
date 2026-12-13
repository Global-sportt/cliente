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

function reply(data: unknown, status = 200) {
  transport = installTransport(() => ({ status, data }));
  return transport;
}

describe('capacidades del plan', () => {
  it('normaliza la proyección y deduplica capacidades', () => {
    const normalized = normalizeCapabilityContext({
      establishmentId: 'est-1',
      plan: { id: 'basic', name: 'Básico' },
      permissions: {
        'establishment:read': 'establishment',
        'convocatorias:create': 'own',
        'clave:invalida': 'global',
      },
      capabilities: ['eventos.gestionar', 'noticias.crear', 'noticias.crear', 7],
    } as never);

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

  it('rechaza una respuesta sin establishmentId, plan o capabilities', () => {
    expect(() => normalizeCapabilityContext({ capabilities: [] } as never)).toThrow(
      ApiError,
    );
    expect(() =>
      normalizeCapabilityContext({ establishmentId: 'est-1' } as never),
    ).toThrow(/contrato de capacidades inválido/);
    expect(() =>
      normalizeCapabilityContext({
        establishmentId: 'est-1',
        capabilities: [],
      } as never),
    ).toThrow(/contrato de capacidades inválido/);
  });

  it('pide el contexto de la sede y descarta capacidades desconocidas', async () => {
    const requests = reply({
      establishmentId: 'est-1',
      plan: { id: 'basic', name: 'Básico' },
      capabilities: ['eventos.gestionar', 'eventos.gestionar', 'capacidad.futura', 42],
    });

    const snapshot = await fetchCapabilities('est-1');

    expect(requests.requests[0].url).toBe('/establishments/est-1/capabilities');
    expect(snapshot).toEqual({
      establishmentId: 'est-1',
      plan: { id: 'basic', name: 'Básico' },
      permissions: {},
      capabilities: ['eventos.gestionar'],
    });
  });

  it('consulta el endpoint de la sede con el cliente real', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: {
        establishmentId: 'est-1',
        plan: { id: 'basic', name: 'Básico' },
        permissions: { 'establishment:read': 'establishment' },
        capabilities: ['eventos.gestionar', 'noticias.crear'],
      },
    }));

    const result = await fetchCapabilities('est-1');

    expect(result.establishmentId).toBe('est-1');
    expect(result.permissions).toEqual({ 'establishment:read': 'establishment' });
    expect(transport.requests[0]?.url).toBe('/establishments/est-1/capabilities');
  });

  it('rechaza capacidades de otra sede', async () => {
    reply({
      establishmentId: 'est-2',
      plan: { id: 'basic', name: 'Básico' },
      capabilities: [],
    });

    await expect(fetchCapabilities('est-1')).rejects.toMatchObject({
      status: 502,
      problem: { code: 'CAPABILITIES_VENUE_MISMATCH' },
    });
  });

  it('propaga el 403 de la API', async () => {
    reply(
      {
        statusCode: 403,
        code: 'PERMISSION_DENIED',
        message: 'Sin permiso.',
      },
      403,
    );

    await expect(fetchCapabilities('est-1')).rejects.toBeInstanceOf(ApiError);
  });
});
