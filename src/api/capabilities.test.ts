/** @vitest-environment node */
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './client';
import { fetchCapabilities } from './capabilities';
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

describe('fetchCapabilities', () => {
  it('pide el contexto de la sede y normaliza las capacidades', async () => {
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
      capabilities: ['eventos.gestionar'],
    });
  });

  it('rechaza un contrato incompleto', async () => {
    reply({ establishmentId: 'est-1', capabilities: [] });

    await expect(fetchCapabilities('est-1')).rejects.toMatchObject({
      status: 502,
      problem: { code: 'CAPABILITIES_CONTRACT_INVALID' },
    });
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
