/** @vitest-environment node */
import {
  sampleData,
  notice,
  makeHttp200Items,
  makeHttp200Items2,
  mockEstablishmentId,
  mockFetchDayCloseNotices,
  makeHttp200Response,
  makePermissionDeniedError,
  makeNetworkError,
} from './mocks/dayCloseNotices.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchDayCloseNotices } from '../../src/api/dayCloseNotices';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

describe('dayCloseNotices API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => (makeHttp200Items()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista los avisos de cierre de la sede con el límite de 50 por defecto', async () => {
    transport.setHandler(() => (makeHttp200Items2()));

    await expect(fetchDayCloseNotices(mockEstablishmentId)).resolves.toEqual([notice]);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/day-close-notices');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({ limit: 50 });
  });

  it('respeta un límite explícito y codifica la sede', async () => {
    transport.setHandler(() => (makeHttp200Items()));

    await expect(fetchDayCloseNotices(mockFetchDayCloseNotices, sampleData.fetchDayCloseNoticesValue)).resolves.toEqual(
      [],
    );

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe(
      '/establishments/sede%20con%20espacio/day-close-notices',
    );
    expect(request.params).toEqual({ limit: 10 });
  });

  it('trata un cuerpo sin items como bandeja vacía', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    await expect(fetchDayCloseNotices(mockEstablishmentId)).resolves.toEqual([]);
  });

  it('propaga el 403 sin reintentar', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));

    await expect(fetchDayCloseNotices(mockEstablishmentId)).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'PERMISSION_DENIED',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('convierte un fallo de red en ApiError 0', async () => {
    transport.setHandler(() => (makeNetworkError()));

    await expect(fetchDayCloseNotices(mockEstablishmentId)).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(transport.requests).toHaveLength(1);
  });
});
