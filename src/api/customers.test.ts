import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchEstablishmentCustomers } from './customers';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

describe('customers API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({
      status: 200,
      data: [],
    }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista clientes con límite en params', async () => {
    await fetchEstablishmentCustomers('est-9', 50);
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-9/customers');
    expect(request.params).toEqual({ limit: 50 });
  });

  it('normaliza un 403 al listar clientes', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'Sin permiso' },
    }));
    await expect(fetchEstablishmentCustomers('est-9')).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });
  });

  it('normaliza red y timeout', async () => {
    transport.setHandler(() => ({ error: 'network' }));
    await expect(fetchEstablishmentCustomers('est-9')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(fetchEstablishmentCustomers('est-9')).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});