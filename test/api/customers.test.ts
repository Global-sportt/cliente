import {
  sampleData,
  makeHttp200Response,
  mockEstablishmentId,
  makePermissionDeniedError,
  makeNetworkError,
  makeTimeoutError,
} from './mocks/customers.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchEstablishmentCustomers } from '../../src/api/customers';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('customers API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp200Response()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista clientes con límite en params', async () => {
    await fetchEstablishmentCustomers(mockEstablishmentId, sampleData.fetchEstablishmentCustomersValue);
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-9/customers');
    expect(request.params).toEqual({ limit: 50 });
  });

  it('normaliza un 403 al listar clientes', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));
    await expect(fetchEstablishmentCustomers(mockEstablishmentId)).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });
  });

  it('normaliza red y timeout', async () => {
    transport.setHandler(() => (makeNetworkError()));
    await expect(fetchEstablishmentCustomers(mockEstablishmentId)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(fetchEstablishmentCustomers(mockEstablishmentId)).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    });
  });
});