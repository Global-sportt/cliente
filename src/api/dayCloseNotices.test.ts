/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchDayCloseNotices } from './dayCloseNotices';
import { installTransport } from './testTransport';

const notice = {
  id: 'close-1',
  date: '2026-12-12',
  establishmentId: 'est-1',
  title: 'Cierre del 2026-12-12',
  body: '12 reservas · 1 no-show · 0 canceladas · $ 450.000',
  url: '/establecimientos/est-1/cierres/2026-12-12',
  createdAt: '2026-12-13T04:05:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

describe('dayCloseNotices API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => ({ status: 200, data: { items: [] } }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista los avisos de cierre de la sede con el límite de 50 por defecto', async () => {
    transport.setHandler(() => ({ status: 200, data: { items: [notice] } }));

    await expect(fetchDayCloseNotices('est-1')).resolves.toEqual([notice]);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/day-close-notices');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({ limit: 50 });
  });

  it('respeta un límite explícito y codifica la sede', async () => {
    transport.setHandler(() => ({ status: 200, data: { items: [] } }));

    await expect(fetchDayCloseNotices('sede con espacio', 10)).resolves.toEqual(
      [],
    );

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe(
      '/establishments/sede%20con%20espacio/day-close-notices',
    );
    expect(request.params).toEqual({ limit: 10 });
  });

  it('trata un cuerpo sin items como bandeja vacía', async () => {
    transport.setHandler(() => ({ status: 200, data: {} }));

    await expect(fetchDayCloseNotices('est-1')).resolves.toEqual([]);
  });

  it('propaga el 403 sin reintentar', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: {
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'Tu membresía no tiene permiso para esta acción.',
      },
    }));

    await expect(fetchDayCloseNotices('est-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'PERMISSION_DENIED',
    });
    expect(transport.requests).toHaveLength(1);
  });

  it('convierte un fallo de red en ApiError 0', async () => {
    transport.setHandler(() => ({ error: 'network' }));

    await expect(fetchDayCloseNotices('est-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(transport.requests).toHaveLength(1);
  });
});
