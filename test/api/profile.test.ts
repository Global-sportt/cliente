import {
  sampleData,
  TICKET,
  makeFile,
  makeHttp200Null,
  makeHttp201TICKET,
  makePresignAvatar,
  makeHttp200Response,
  makeRealTicket,
  makeSummary,
  makeMyProfileInput,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  mockEmail2,
  makeHttp200UserId,
  makeHttp200UserId2,
  mockDate,
  mockBirthDateProblem,
  mockBirthDateProblem2,
  mockBirthDateProblem3,
  mockBirthDateProblem4,
  mockBirthDateProblem5,
  mockBirthDateProblem6,
} from './mocks/profile.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout } from '../../src/api/client';
import { AVATAR_MAX_BYTES, avatarFileProblem, birthDateProblem, presignAvatar, replaceAvatar, updateMyProfile, uploadAvatarFile, type AvatarUploadTicket } from '../../src/api/profile';
import { installTransport, type TransportReply } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

function imageFile(type = 'image/png', size = 2048): File {
  const file = new File(makeFile(), 'foto.png', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

let transport: ReturnType<typeof installTransport>;

describe('perfil propio (mtuf)', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp200Null()));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('firma la carga del avatar con tipo y tamaño', async () => {
    transport.setHandler(() => (makeHttp201TICKET()));

    await expect(
      presignAvatar(makePresignAvatar()),
    ).resolves.toEqual(TICKET);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/me/uploads/avatar');
    expect(request.method).toBe('post');
    expect(request.data).toBe(
      JSON.stringify({ contentType: 'image/png', sizeBytes: 2048 }),
    );
  });

  it('sube el archivo a la URL firmada sin credenciales del portal', async () => {
    const fetchMock = vi.fn(async () => new Response(null, makeHttp200Response()));
    vi.stubGlobal('fetch', fetchMock);

    await uploadAvatarFile(TICKET, imageFile());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(TICKET.uploadUrl);
    expect(init.method).toBe('PUT');
    // Sólo las cabeceras firmadas: ni sesión, ni CSRF, ni cookies del portal.
    expect(init.headers).toEqual({ 'content-type': 'image/png' });
    expect(JSON.stringify(init)).not.toContain('Authorization');
  });

  it('rechaza un cuerpo que no pesa lo firmado antes de enviarlo', async () => {
    const fetchMock = vi.fn(async () => new Response(null, makeHttp200Response()));
    vi.stubGlobal('fetch', fetchMock);

    // La firma cubre `content-length`; un cuerpo de otro tamaño sería un 403.
    await expect(
      uploadAvatarFile(TICKET, imageFile(sampleData.imagePng, sampleData.imageFileValue)),
    ).rejects.toMatchObject({ status: 400, code: 'AVATAR_FILE_INVALID' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('usa el Content-Length del ticket real para comprobar el avatar', async () => {
    // `POST /me/uploads/avatar` de `api-cu-cuentas` no devuelve `sizeBytes`:
    // firma `content-length` y lo reenvía en `headers`.
    const realTicket: AvatarUploadTicket = makeRealTicket();
    const fetchMock = vi.fn(async () => new Response(null, makeHttp200Response()));
    vi.stubGlobal('fetch', fetchMock);

    await uploadAvatarFile(realTicket, imageFile());

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.keys(init.headers as Record<string, string>)).toEqual([
      'Content-Type',
    ]);
    await expect(
      uploadAvatarFile(realTicket, imageFile(sampleData.imagePng, sampleData.imageFileValue)),
    ).rejects.toMatchObject({ status: 400, code: 'AVATAR_FILE_INVALID' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('traduce un fallo del almacenamiento a ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 403 })),
    );

    await expect(uploadAvatarFile(TICKET, imageFile())).rejects.toMatchObject({
      status: 403,
      code: 'AVATAR_UPLOAD_FAILED',
    });
  });

  it('traduce una caída de red al subir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );

    await expect(uploadAvatarFile(TICKET, imageFile())).rejects.toMatchObject({
      status: 0,
      code: 'AVATAR_UPLOAD_FAILED',
    });
  });

  it('guarda la fecha de nacimiento con PATCH /me/profile', async () => {
    const summary = makeSummary();
    transport.setHandler(() => ({ status: 200, data: summary }));

    await expect(updateMyProfile(makeMyProfileInput())).resolves.toEqual(
      summary,
    );

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/me/profile');
    expect(request.method).toBe('patch');
    expect(request.data).toBe(JSON.stringify({ birthDate: '1995-04-23' }));
  });

  it('no escribe el perfil si la cuenta cambia mientras el PATCH está en vuelo', async () => {
    let sendReply!: (reply: TransportReply) => void;
    const reply = new Promise<TransportReply>((resolve) => {
      sendReply = resolve;
    });
    let markSent!: () => void;
    const sent = new Promise<void>((resolve) => {
      markSent = resolve;
    });
    let userId = 'first';
    transport.setHandler(({ url, method }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: userId }, accessToken: userId },
        };
      }
      if (url === '/auth/logout') return makeHttp204Response();
      if (url === '/me/profile' && method === 'patch') {
        markSent();
        return reply;
      }
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    await login(mockEmail, mockPassword);
    try {
      const patch = updateMyProfile(makeMyProfileInput());
      const result = expect(patch).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      await sent;
      userId = 'second';
      await login(mockEmail2, mockPassword);
      sendReply(makeHttp200UserId());
      await result;
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/me/profile',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });

  it('reemplaza la foto en tres pasos y devuelve la URL pública', async () => {
    transport.setHandler(() => (makeHttp201TICKET()));
    const fetchMock = vi.fn(async () => new Response(null, makeHttp200Response()));
    vi.stubGlobal('fetch', fetchMock);

    transport.setHandler((request) =>
      request.url === '/me/uploads/avatar'
        ? makeHttp201TICKET()
        : makeHttp200UserId2(),
    );

    await expect(replaceAvatar(imageFile())).resolves.toBe(TICKET.publicUrl);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const urls = transport.requests.map((request) => `${request.method} ${request.url}`);
    expect(urls).toEqual(['post /me/uploads/avatar', 'patch /me/profile']);
    expect(transport.requests.at(-1)!.data).toBe(
      JSON.stringify({ avatarUrl: TICKET.publicUrl }),
    );
  });

  it('rechaza el archivo inválido antes de pedir la URL firmada', async () => {
    await expect(replaceAvatar(imageFile(sampleData.applicationPdf))).rejects.toMatchObject({
      status: 400,
      code: 'AVATAR_FILE_INVALID',
    });
    expect(transport.requests).toHaveLength(0);
  });

  it('no sube ni guarda la foto si la sesión cambió mientras se firmaba', async () => {
    let finishPresign!: (reply: TransportReply) => void;
    const presign = new Promise<TransportReply>((resolve) => {
      finishPresign = resolve;
    });
    let markPresign!: () => void;
    const presigning = new Promise<void>((resolve) => {
      markPresign = resolve;
    });
    let userId = 'u1';
    transport.setHandler(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: userId }, accessToken: userId },
        };
      }
      if (url === '/auth/logout') return makeHttp204Response();
      if (url === '/me/uploads/avatar') {
        markPresign();
        return presign;
      }
      throw new Error(`Solicitud inesperada: ${url}`);
    });
    const fetchMock = vi.fn(async () => new Response(null, makeHttp200Response()));
    vi.stubGlobal('fetch', fetchMock);

    await login(mockEmail, mockPassword);
    try {
      const replacement = replaceAvatar(imageFile());
      const result = expect(replacement).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      await presigning;

      // Misma cuenta, sesión nueva: la marca de versión cambia aunque el id
      // del usuario sea el mismo.
      await logout();
      userId = 'u1';
      await login(mockEmail, mockPassword);
      finishPresign(makeHttp201TICKET());
      await result;

      expect(fetchMock).not.toHaveBeenCalled();
      expect(
        transport.requests.filter(({ url }) => url === '/me/profile'),
      ).toHaveLength(0);
    } finally {
      await logout();
    }
  });

  it('no guarda el avatar si la sesión cambió durante el PUT, con el mismo id', async () => {
    let finishUpload!: (response: Response) => void;
    let markUpload!: () => void;
    const uploading = new Promise<void>((resolve) => {
      markUpload = resolve;
    });
    const fetchMock = vi.fn(() => {
      markUpload();
      return new Promise<Response>((resolve) => {
        finishUpload = resolve;
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    let userId = 'u1';
    transport.setHandler(({ url }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: userId }, accessToken: userId },
        };
      }
      if (url === '/auth/logout') return makeHttp204Response();
      if (url === '/me/uploads/avatar') return makeHttp201TICKET();
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    await login(mockEmail, mockPassword);
    try {
      const replacement = replaceAvatar(imageFile());
      const result = expect(replacement).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      await uploading;

      // Cerrar y volver a entrar con la misma cuenta invalida el paso tardío:
      // el PATCH no puede guardar la foto que subió la sesión anterior.
      await logout();
      userId = 'u1';
      await login(mockEmail, mockPassword);
      finishUpload(new Response(null, makeHttp200Response()));
      await result;

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(
        transport.requests.filter(({ url }) => url === '/me/profile'),
      ).toHaveLength(0);
    } finally {
      await logout();
    }
  });

  it('valida tipo, tamaño y archivo vacío', () => {
    expect(avatarFileProblem(imageFile(sampleData.imageJpeg, sampleData.imageFileValue))).toBeNull();
    expect(avatarFileProblem(imageFile(sampleData.applicationPdf, sampleData.imageFileValue))).toBe('type');
    expect(avatarFileProblem(imageFile(sampleData.imagePng, sampleData.zero))).toBe('empty');
    expect(avatarFileProblem(imageFile(sampleData.imagePng, AVATAR_MAX_BYTES + 1))).toBe(
      'size',
    );
    expect(avatarFileProblem(imageFile(sampleData.imagePng, AVATAR_MAX_BYTES))).toBeNull();
  });

  it('valida la fecha de nacimiento con las reglas del contrato', () => {
    const now = new Date(mockDate);

    expect(birthDateProblem(mockBirthDateProblem, now)).toBeNull();
    expect(birthDateProblem(sampleData.spaces, now)).toBe('missing');
    expect(birthDateProblem(sampleData.birthDateProblemInput, now)).toBe('format');
    expect(birthDateProblem(mockBirthDateProblem2, now)).toBe('invalid');
    // El mismo día de hoy no es una fecha pasada; la API responde 400.
    expect(birthDateProblem(mockBirthDateProblem3, now)).toBe('future');
    expect(birthDateProblem(mockBirthDateProblem4, now)).toBe('future');
    // Cumple 13 el 13 de diciembre de 2026: un día antes todavía no.
    expect(birthDateProblem(mockBirthDateProblem5, now)).toBe('age');
    expect(birthDateProblem(mockBirthDateProblem6, now)).toBeNull();
  });
});
