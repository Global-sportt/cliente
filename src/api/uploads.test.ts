import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport, runLateSessionSwitch } from './testTransport';
import { ApiError, login, logout } from './client';
import { PREVIEW_USER } from '../auth/routePreview';
import {
  SPACE_IMAGE_MAX_BYTES,
  presignEstablishmentImage,
  presignSpaceImage,
  uploadEstablishmentImage,
  uploadSpaceImage,
  uploadToSignedUrl,
  validateImageFile,
  type UploadTicket,
} from './uploads';

const ticket: UploadTicket = {
  uploadUrl: 'https://r2.example.com/signed?X-Amz-Signature=abc',
  method: 'PUT',
  headers: { 'Content-Type': 'image/png' },
  key: 'establishments/est-1/spaces/space-1/uuid.png',
  publicUrl: 'https://cdn.example.com/establishments/est-1/spaces/space-1/uuid.png',
  expiresAt: '2026-12-05T12:15:00.000Z',
  maxBytes: SPACE_IMAGE_MAX_BYTES,
  // La firma cubre `content-length`: el cuerpo de la prueba pesa 3 bytes.
  sizeBytes: 3,
};

let transport: ReturnType<typeof installTransport>;
let fetchMock: ReturnType<typeof vi.fn>;

/**
 * Transporte mínimo para cambiar de cuenta dentro de una prueba: el login
 * devuelve un usuario distinto según el correo, de modo que la versión de
 * sesión cambia al entrar la segunda cuenta.
 */
function installSessionSwitch() {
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
    if (url === '/establishments/est-1/uploads/images') {
      return { status: 201, data: ticket };
    }
    throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
  });
}

/** Resuelve a `{ url }` o `{ error }` para poder afirmar lo que NO llegó. */
async function settle(promise: Promise<string>): Promise<{
  url: string | null;
  error: unknown;
}> {
  try {
    return { url: await promise, error: null };
  } catch (error) {
    return { url: null, error };
  }
}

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

describe('carga de fotos de cancha (api-cu-gestion)', () => {
  it('acepta solo JPG, PNG o WebP dentro del máximo', () => {
    expect(validateImageFile({ type: 'image/png', size: 1024 })).toEqual({
      ok: true,
      contentType: 'image/png',
      sizeBytes: 1024,
    });
    expect(validateImageFile({ type: 'image/webp', size: 1024 }).ok).toBe(true);
    expect(validateImageFile({ type: 'image/gif', size: 1024 })).toEqual({
      ok: false,
      error: 'Usa una imagen JPG, PNG o WebP.',
    });
    expect(validateImageFile({ type: 'image/png', size: 0 })).toEqual({
      ok: false,
      error: 'La imagen está vacía o no se pudo leer.',
    });
    expect(
      validateImageFile({ type: 'image/png', size: SPACE_IMAGE_MAX_BYTES + 1 }),
    ).toEqual({
      ok: false,
      error: 'La imagen supera 20 MB.',
    });
  });

  it('pide la firma con kind=space y el tamaño declarado', async () => {
    const response = await presignSpaceImage('est-1', {
      spaceId: 'space-1',
      contentType: 'image/png',
      sizeBytes: 2048,
    });

    expect(response.publicUrl).toBe(ticket.publicUrl);
    const request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/uploads/images');
    expect(JSON.parse(request.data as string)).toEqual({
      kind: 'space',
      spaceId: 'space-1',
      contentType: 'image/png',
      sizeBytes: 2048,
    });
  });

  it('sube con el PUT firmado sin cabeceras del portal', async () => {
    const body = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await uploadToSignedUrl(ticket, body);

    expect(fetchMock).toHaveBeenCalledWith(ticket.uploadUrl, {
      method: 'PUT',
      headers: ticket.headers,
      body,
    });
    // La firma es el permiso: nada de Authorization ni CSRF.
    const [, init] = fetchMock.mock.calls[0];
    expect(Object.keys(init.headers as Record<string, string>)).toEqual([
      'Content-Type',
    ]);
  });

  it('propaga el fallo de la subida', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403 });
    await expect(
      uploadToSignedUrl(ticket, new Blob([new Uint8Array([1, 2, 3])])),
    ).rejects.toThrow('La carga de la imagen falló (403). Intenta de nuevo.');
  });

  it('no envía un cuerpo que no pesa lo firmado', async () => {
    // El tamaño firmado es exacto: otro cuerpo lo rechazaría el almacenamiento,
    // así que no se gasta la subida.
    await expect(
      uploadToSignedUrl(ticket, new Blob([new Uint8Array([1, 2])])),
    ).rejects.toThrow('La imagen cambió de tamaño desde que se preparó la subida');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deriva el tamaño firmado del Content-Length que devuelve la API', async () => {
    // El ticket real no trae `sizeBytes`: la firma vive en la cabecera.
    const realTicket: UploadTicket = {
      ...ticket,
      sizeBytes: undefined,
      headers: { 'Content-Type': 'image/png', 'Content-Length': '3' },
    };

    await uploadToSignedUrl(realTicket, new Blob([new Uint8Array([1, 2, 3])]));

    const [, init] = fetchMock.mock.calls[0];
    // `content-length` es prohibida en `fetch`: la pone el navegador.
    expect(Object.keys(init.headers as Record<string, string>)).toEqual([
      'Content-Type',
    ]);
    await expect(
      uploadToSignedUrl(realTicket, new Blob([new Uint8Array([1, 2])])),
    ).rejects.toThrow('La imagen cambió de tamaño desde que se preparó la subida');
  });

  it('no bloquea una subida que el ticket no permite comprobar', async () => {
    const legacy: UploadTicket = {
      ...ticket,
      sizeBytes: undefined,
      headers: { 'Content-Type': 'image/png' },
    };

    await expect(
      uploadToSignedUrl(legacy, new Blob([new Uint8Array([9])])),
    ).resolves.toBeUndefined();
  });

  it('firma, sube y devuelve la URL pública', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'cancha.png', {
      type: 'image/png',
    });

    await expect(uploadSpaceImage('est-1', 'space-1', file)).resolves.toBe(
      ticket.publicUrl,
    );
    expect(JSON.parse(transport.requests.at(-1)!.data as string)).toMatchObject({
      kind: 'space',
      spaceId: 'space-1',
      sizeBytes: file.size,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('descarta la URL si otra cuenta entra durante el PUT firmado', async () => {
    // El PUT firmado no pasa por el cliente del portal: la subida que empezó
    // A termina después de que B entró, y su URL no puede entregarse.
    installSessionSwitch();
    await login('ana@example.test', 'secreta');
    fetchMock.mockImplementationOnce(async () => {
      await logout();
      await login('bruno@example.test', 'secreta');
      return { ok: true, status: 200 };
    });

    const file = new File([new Uint8Array([1, 2, 3])], 'cancha.png', {
      type: 'image/png',
    });
    const outcome = await settle(uploadSpaceImage('est-1', 'space-1', file));
    await logout();

    // La imagen llegó al almacenamiento, pero la URL no se le devuelve a nadie.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(ticket.uploadUrl);
    expect(outcome.url).toBeNull();
    expect((outcome.error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(outcome.error).toBeInstanceOf(ApiError);
    expect((outcome.error as ApiError).problem.message).toBe(
      'La sesión cambió durante la operación.',
    );
  });

  it('descarta la URL del logo si la sesión cambia durante el PUT firmado', async () => {
    installSessionSwitch();
    await login('ana@example.test', 'secreta');
    fetchMock.mockImplementationOnce(async () => {
      await logout();
      await login('bruno@example.test', 'secreta');
      return { ok: true, status: 200 };
    });

    const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', {
      type: 'image/png',
    });
    const outcome = await settle(uploadEstablishmentImage('est-1', file));
    await logout();

    expect(outcome.url).toBeNull();
    expect((outcome.error as { code?: string }).code).toBe('SESSION_CHANGED');
  });

  it('no firma un archivo inválido', async () => {
    const file = new File(['hola'], 'notas.txt', { type: 'text/plain' });
    await expect(uploadSpaceImage('est-1', 'space-1', file)).rejects.toThrow(
      'Usa una imagen JPG, PNG o WebP.',
    );
    expect(transport.requests).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('carga de la identidad visual de la sede', () => {
  it('pide la firma con kind=establishment y sin spaceId', async () => {
    await presignEstablishmentImage('est-1', {
      contentType: 'image/webp',
      sizeBytes: 4096,
    });

    const request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/uploads/images');
    expect(JSON.parse(request.data as string)).toEqual({
      kind: 'establishment',
      contentType: 'image/webp',
      sizeBytes: 4096,
    });
  });

  it('firma, sube y devuelve la URL pública del logo', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', {
      type: 'image/png',
    });

    await expect(uploadEstablishmentImage('est-1', file)).resolves.toBe(
      ticket.publicUrl,
    );
    expect(JSON.parse(transport.requests.at(-1)!.data as string)).toMatchObject({
      kind: 'establishment',
      contentType: 'image/png',
      sizeBytes: file.size,
    });
    expect(JSON.parse(transport.requests.at(-1)!.data as string)).not.toHaveProperty(
      'spaceId',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('no firma un archivo inválido', async () => {
    const file = new File(['hola'], 'notas.txt', { type: 'text/plain' });
    await expect(uploadEstablishmentImage('est-1', file)).rejects.toThrow(
      'Usa una imagen JPG, PNG o WebP.',
    );
    expect(transport.requests).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no firma la portada de la sede bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () =>
        presignEstablishmentImage('est-1', {
          contentType: 'image/png',
          sizeBytes: 1024,
        }),
      { url: '/establishments/est-1/uploads/images', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/uploads/images'),
    ).toHaveLength(1);
  });
});
