import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout } from '../../src/api/client';
import { PREVIEW_USER } from '../../src/auth/routePreview';
import {
  MARKETING_BANNER_ACCEPT,
  MARKETING_BANNER_MAX_BYTES,
  presignMarketingBanner,
  uploadMarketingBanner,
  validateMarketingBannerFile,
} from '../../src/api/uploads';
import { installTransport } from './mocks/testTransport.mock';

const ticket = {
  uploadUrl: 'https://storage.example.test/banner?sig=1',
  method: 'PUT' as const,
  headers: { 'Content-Type': 'image/png', 'Content-Length': '6' },
  key: 'marketing/banners/banner.png',
  publicUrl: 'https://cdn.example.test/marketing/banners/banner.png',
  expiresAt: '2026-12-31T13:00:00.000Z',
  maxBytes: 5_000_000,
};

let transport: ReturnType<typeof installTransport>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport(() => ({ status: 201, data: ticket }));
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('banner de Marketing', () => {
  it('solo acepta JPEG o PNG hasta 5 000 000 bytes', () => {
    expect(MARKETING_BANNER_ACCEPT).toBe('image/jpeg,image/png');
    expect(validateMarketingBannerFile({ type: 'image/png', size: 1024 })).toEqual({
      ok: true,
      contentType: 'image/png',
      sizeBytes: 1024,
    });
    expect(
      validateMarketingBannerFile({
        type: 'image/jpeg',
        size: MARKETING_BANNER_MAX_BYTES,
      }),
    ).toEqual({
      ok: true,
      contentType: 'image/jpeg',
      sizeBytes: MARKETING_BANNER_MAX_BYTES,
    });
    expect(validateMarketingBannerFile({ type: 'image/webp', size: 1024 })).toEqual({
      ok: false,
      error: 'Usa una imagen JPG o PNG.',
    });
    expect(validateMarketingBannerFile({ type: 'image/png', size: 0 })).toEqual({
      ok: false,
      error: 'La imagen está vacía o no se pudo leer.',
    });
    expect(validateMarketingBannerFile({ type: 'image/png', size: Number.NaN })).toEqual({
      ok: false,
      error: 'La imagen está vacía o no se pudo leer.',
    });
    expect(
      validateMarketingBannerFile({
        type: 'image/png',
        size: MARKETING_BANNER_MAX_BYTES + 1,
      }),
    ).toEqual({ ok: false, error: 'La imagen supera 5 MB.' });
  });

  it('firma el banner en /admin/marketing/uploads/banner con el tamaño declarado', async () => {
    await presignMarketingBanner({ contentType: 'image/png', sizeBytes: 2048 });

    const request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/admin/marketing/uploads/banner');
    expect(JSON.parse(request.data as string)).toEqual({
      contentType: 'image/png',
      sizeBytes: 2048,
    });
  });

  it('sube el banner con el PUT firmado y devuelve la URL pública', async () => {
    const file = new File([new Uint8Array(6)], 'banner.png', { type: 'image/png' });

    await expect(uploadMarketingBanner(file)).resolves.toBe(ticket.publicUrl);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(ticket.uploadUrl);
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe('PUT');
    expect(init.headers).toEqual({ 'Content-Type': 'image/png' });
  });

  it('no firma un banner WebP ni uno que supera el máximo', async () => {
    const webp = new File(['banner'], 'banner.webp', { type: 'image/webp' });
    await expect(uploadMarketingBanner(webp)).rejects.toThrow('Usa una imagen JPG o PNG.');

    const big = new File([new Uint8Array(1)], 'banner.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: MARKETING_BANNER_MAX_BYTES + 1 });
    await expect(uploadMarketingBanner(big)).rejects.toThrow('La imagen supera 5 MB.');

    expect(transport.requests).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('descarta la URL del banner si la sesión cambia durante el PUT', async () => {
    transport.setHandler((request) => {
      const url = request.url ?? '';
      if (url === '/auth/login') {
        const email = String(JSON.parse(String(request.data)).email ?? '');
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: email }, accessToken: email },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      if (url === '/admin/marketing/uploads/banner') return { status: 201, data: ticket };
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });
    await login('first@example.test', 'password');
    fetchMock.mockImplementationOnce(async () => {
      await logout();
      await login('second@example.test', 'password');
      return { ok: true, status: 200 };
    });

    const file = new File([new Uint8Array(6)], 'banner.png', { type: 'image/png' });
    const outcome = await uploadMarketingBanner(file).catch((error: unknown) => error);
    await logout();

    expect(outcome).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
