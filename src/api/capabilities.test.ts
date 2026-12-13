/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  capabilityKeys,
  fetchCapabilities,
  type CapabilitiesSnapshot,
} from './capabilities';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
});

const snapshot: CapabilitiesSnapshot = {
  establishmentId: 'e1',
  plan: { id: 'basic', name: 'Básico' },
  capabilities: ['eventos.gestionar', 'noticias.crear'],
};

describe('fetchCapabilities', () => {
  it('normaliza plan y capacidades de la sede', async () => {
    transport.setHandler(() => ({ status: 200, data: snapshot }));

    const result = await fetchCapabilities('e1');

    expect(result).toEqual(snapshot);
    expect(transport.requests[0].url).toBe('/establishments/e1/capabilities');
    expect(transport.requests[0].method).toBe('get');
  });

  it('descarta capacidades desconocidas y duplicadas', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        ...snapshot,
        capabilities: ['eventos.gestionar', 'eventos.gestionar', 'capacidad.futura'],
      },
    }));

    const result = await fetchCapabilities('e1');

    expect(result.capabilities).toEqual(['eventos.gestionar']);
  });

  it('falla con 502 si el plan no llega', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { establishmentId: 'e1', capabilities: [] },
    }));

    await expect(fetchCapabilities('e1')).rejects.toMatchObject({ status: 502 });
  });

  it('falla con 502 si las capacidades no son una lista', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...snapshot, capabilities: 'todo' },
    }));

    await expect(fetchCapabilities('e1')).rejects.toMatchObject({ status: 502 });
  });

  it('falla con 502 si la API responde otra sede', async () => {
    transport.setHandler(() => ({ status: 200, data: { ...snapshot, establishmentId: 'e2' } }));

    await expect(fetchCapabilities('e1')).rejects.toMatchObject({ status: 502 });
  });

  it('expone la clave de caché por sede', () => {
    expect(capabilityKeys.forEstablishment('e1')).toEqual([
      'establishments',
      'e1',
      'capabilities',
    ]);
    expect(capabilityKeys.forEstablishment()).toEqual([
      'establishments',
      null,
      'capabilities',
    ]);
  });
});
