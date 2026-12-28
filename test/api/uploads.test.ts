import {
  ticket,
  makeHttp204Response,
  makeHttp201Ticket,
  makeFnResponse,
  makeValidateImageFile,
  makeValidateImageFile2,
  makeValidateImageFile3,
  makeValidateImageFile4,
  mockEstablishmentId,
  makePresignSpaceImage,
  makeUint8Array,
  makeBlob,
  makeMockResponse,
  makeUint8Array2,
  makeRealTicket,
  makeLegacy,
  makeUint8Array3,
  makeFile,
  mockUploadSpaceImage,
  mockEmail,
  mockPassword,
  mockEmail2,
  makeFile2,
  makeFile3,
  makePresignEstablishmentImage,
  makePresignEstablishmentImage2,
  makeRunLateSessionSwitch,
} from './mocks/uploads.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport, runLateSessionSwitch } from './mocks/testTransport.mock';
import { ApiError, login, logout } from '../../src/api/client';
import { PREVIEW_USER } from '../../src/auth/routePreview';
import { SPACE_IMAGE_MAX_BYTES, presignEstablishmentImage, presignSpaceImage, uploadEstablishmentImage, uploadSpaceImage, uploadToSignedUrl, validateImageFile, type UploadTicket } from '../../src/api/uploads';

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
    if (url === '/auth/logout') return makeHttp204Response();
    if (url === '/establishments/est-1/uploads/images') {
      return makeHttp201Ticket();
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
  transport = installTransport(() => (makeHttp201Ticket()));
  fetchMock = vi.fn().mockResolvedValue(makeFnResponse());
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('carga de fotos de cancha (api-cu-gestion)', () => {
  it('acepta solo JPG, PNG o WebP dentro del máximo', () => {
    expect(validateImageFile(makeValidateImageFile())).toEqual({
      ok: true,
      contentType: 'image/png',
      sizeBytes: 1024,
    });
    expect(validateImageFile(makeValidateImageFile2()).ok).toBe(true);
    expect(validateImageFile(makeValidateImageFile3())).toEqual({
      ok: false,
      error: 'Usa una imagen JPG, PNG o WebP.',
    });
    expect(validateImageFile(makeValidateImageFile4())).toEqual({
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
    const response = await presignSpaceImage(mockEstablishmentId, makePresignSpaceImage());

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
    const body = new Blob([new Uint8Array(makeUint8Array())], makeBlob());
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
    fetchMock.mockResolvedValue(makeMockResponse());
    await expect(
      uploadToSignedUrl(ticket, new Blob([new Uint8Array(makeUint8Array())])),
    ).rejects.toThrow('La carga de la imagen falló (403). Intenta de nuevo.');
  });

  it('no envía un cuerpo que no pesa lo firmado', async () => {
    // El tamaño firmado es exacto: otro cuerpo lo rechazaría el almacenamiento,
    // así que no se gasta la subida.
    await expect(
      uploadToSignedUrl(ticket, new Blob([new Uint8Array(makeUint8Array2())])),
    ).rejects.toThrow('La imagen cambió de tamaño desde que se preparó la subida');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deriva el tamaño firmado del Content-Length que devuelve la API', async () => {
    // El ticket real no trae `sizeBytes`: la firma vive en la cabecera.
    const realTicket: UploadTicket = makeRealTicket();

    await uploadToSignedUrl(realTicket, new Blob([new Uint8Array(makeUint8Array())]));

    const [, init] = fetchMock.mock.calls[0];
    // `content-length` es prohibida en `fetch`: la pone el navegador.
    expect(Object.keys(init.headers as Record<string, string>)).toEqual([
      'Content-Type',
    ]);
    await expect(
      uploadToSignedUrl(realTicket, new Blob([new Uint8Array(makeUint8Array2())])),
    ).rejects.toThrow('La imagen cambió de tamaño desde que se preparó la subida');
  });

  it('no bloquea una subida que el ticket no permite comprobar', async () => {
    const legacy: UploadTicket = makeLegacy();

    await expect(
      uploadToSignedUrl(legacy, new Blob([new Uint8Array(makeUint8Array3())])),
    ).resolves.toBeUndefined();
  });

  it('firma, sube y devuelve la URL pública', async () => {
    const file = new File([new Uint8Array(makeUint8Array())], 'cancha.png', makeFile());

    await expect(uploadSpaceImage(mockEstablishmentId, mockUploadSpaceImage, file)).resolves.toBe(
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
    await login(mockEmail, mockPassword);
    fetchMock.mockImplementationOnce(async () => {
      await logout();
      await login(mockEmail2, mockPassword);
      return makeFnResponse();
    });

    const file = new File([new Uint8Array(makeUint8Array())], 'cancha.png', makeFile());
    const outcome = await settle(uploadSpaceImage(mockEstablishmentId, mockUploadSpaceImage, file));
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
    await login(mockEmail, mockPassword);
    fetchMock.mockImplementationOnce(async () => {
      await logout();
      await login(mockEmail2, mockPassword);
      return makeFnResponse();
    });

    const file = new File([new Uint8Array(makeUint8Array())], 'logo.png', makeFile());
    const outcome = await settle(uploadEstablishmentImage(mockEstablishmentId, file));
    await logout();

    expect(outcome.url).toBeNull();
    expect((outcome.error as { code?: string }).code).toBe('SESSION_CHANGED');
  });

  it('no firma un archivo inválido', async () => {
    const file = new File(makeFile2(), 'notas.txt', makeFile3());
    await expect(uploadSpaceImage(mockEstablishmentId, mockUploadSpaceImage, file)).rejects.toThrow(
      'Usa una imagen JPG, PNG o WebP.',
    );
    expect(transport.requests).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('carga de la identidad visual de la sede', () => {
  it('pide la firma con kind=establishment y sin spaceId', async () => {
    await presignEstablishmentImage(mockEstablishmentId, makePresignEstablishmentImage());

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
    const file = new File([new Uint8Array(makeUint8Array())], 'logo.png', makeFile());

    await expect(uploadEstablishmentImage(mockEstablishmentId, file)).resolves.toBe(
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
    const file = new File(makeFile2(), 'notas.txt', makeFile3());
    await expect(uploadEstablishmentImage(mockEstablishmentId, file)).rejects.toThrow(
      'Usa una imagen JPG, PNG o WebP.',
    );
    expect(transport.requests).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no firma la portada de la sede bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () =>
        presignEstablishmentImage(mockEstablishmentId, makePresignEstablishmentImage2()),
      makeRunLateSessionSwitch(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/uploads/images'),
    ).toHaveLength(1);
  });
});
