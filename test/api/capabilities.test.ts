/** @vitest-environment node */
import {
  sampleData,
  context,
  makeEstablishmentId,
  makeHttp200Context,
  mockEstablishmentId,
  makeHttp200Response,
} from './mocks/capabilities.mock';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import {
  fetchCapabilities,
  hasCapability,
  normalizeCapabilityContext,
} from '../../src/api/capabilities';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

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
    expect(hasCapability(normalized, sampleData.noticiasCrear)).toBe(true);
    expect(hasCapability(normalized, sampleData.convocatoriasLanzar)).toBe(false);
  });

  it('rechaza una respuesta sin establishmentId o capabilities', () => {
    expect(() => normalizeCapabilityContext({ capabilities: [] } as never)).toThrow(
      ApiError,
    );
    expect(() =>
      normalizeCapabilityContext(makeEstablishmentId() as never),
    ).toThrow(/contrato de capacidades inválido/);
  });

  it('consulta el endpoint de la sede con el cliente real', async () => {
    transport = installTransport(() => (makeHttp200Context()));

    const result = await fetchCapabilities(mockEstablishmentId);

    expect(result.establishmentId).toBe('est-1');
    expect(transport.requests[0]?.url).toBe('/establishments/est-1/capabilities');
  });

  it('rechaza capacidades de otra sede', async () => {
    transport = installTransport(() => (makeHttp200Response()));

    await expect(fetchCapabilities(mockEstablishmentId)).rejects.toThrow(/otra sede/);
  });
});
