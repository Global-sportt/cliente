import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout } from './client';
import {
  accessErrorMessage,
  apiMessage,
  createSpace,
  createMyEstablishment,
  fetchEstablishment,
  fetchMyEstablishments,
  fetchSpaceAvailability,
  fetchSpaces,
  rotateTransferKey,
  updateEstablishment,
  updateSpace,
} from './establishments';
import { installTransport, runLateSessionSwitch, type TransportReply } from './testTransport';
import { PREVIEW_USER } from '../auth/routePreview';

describe('accessErrorMessage', () => {
  it('mapea 401 y 403 de tenant', () => {
    expect(
      accessErrorMessage(new ApiError(401, { status: 401, code: 'X', message: 'm' })),
    ).toMatch(/sesión expiró/i);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'TENANT_FORBIDDEN',
          message: 'm',
        }),
      ),
    ).toMatch(/membresía activa/);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'PERMISSION_DENIED',
          message: 'm',
        }),
      ),
    ).toMatch(/tu rol no tiene permiso/i);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'CAPABILITY_DENIED',
          message: 'm',
        }),
      ),
    ).toMatch(/plan de esta sede no incluye/i);
  });

  it('devuelve null para otros errores y conserva el 403 específico del dominio', () => {
    expect(accessErrorMessage(new Error('x'))).toBeNull();
    expect(accessErrorMessage(new ApiError(500, { status: 500, code: 'X', message: 'm' }))).toBeNull();
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'SHIFT_OVERRIDE_FORBIDDEN',
          message: 'No puedes anular este cierre.',
        }),
      ),
    ).toBeNull();
  });
});

let transport: ReturnType<typeof installTransport>;
const onboarding = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  address: 'Calle 10',
  city: 'Bogotá',
  contactEmail: 'first@example.test',
  contactPhone: '5550101',
  sport: 'futbol',
  transferKey: 'referencia',
};

describe('establishments API client', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({ status: 200, data: {} }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consume el cliente Axios con params y data', async () => {
    await fetchMyEstablishments();
    expect(transport.requests.at(-1)!.url).toBe('/me/establishments');

    await fetchEstablishment('e1');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/e1');

    await fetchSpaces('e1');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/e1/spaces');

    await fetchSpaceAvailability('e1', 's1', '2026-02-01');
    let request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces/s1/availability');
    expect(request.params).toEqual({ date: '2026-02-01' });

    await createSpace('e1', {
      name: 'Cancha',
      sport: 'futbol',
      slotMinutes: 60,
      bufferMinutes: 0,
      status: 'active',
    });
    request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces');
    expect(request.method).toBe('post');

    await updateSpace('e1', 's1', { name: 'Nueva' });
    request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces/s1');
    expect(request.method).toBe('patch');
    expect(request.data).toBe('{"name":"Nueva"}');
  });

  it('updateEstablishment envía logo, banner y colores del branding', async () => {
    await updateEstablishment('e1', {
      logoUrl: 'https://cdn.example.com/establishments/e1/profile/logo.png',
      bannerUrl: null,
      primaryColor: '#082b55',
      secondaryColor: '#08c',
    });

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1');
    expect(request.method).toBe('patch');
    expect(JSON.parse(request.data as string)).toEqual({
      logoUrl: 'https://cdn.example.com/establishments/e1/profile/logo.png',
      bannerUrl: null,
      primaryColor: '#082b55',
      secondaryColor: '#08c',
    });
  });

  it('updateEstablishment envía el CSRF de la cookie y normaliza errores', async () => {
    document.cookie = 'reservas_csrf=csrf-update';
    await updateEstablishment('e1', { paymentReminderMessageTemplate: 'Hola {{codigo}}' });
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1');
    expect(request.method).toBe('patch');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-update');
    expect(request.data).toBe('{"paymentReminderMessageTemplate":"Hola {{codigo}}"}');

    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'sin permiso' },
    }));
    await expect(
      updateEstablishment('e1', { paymentReminderMessageTemplate: 'x' }),
    ).rejects.toMatchObject({ status: 403, code: 'PERMISSION_DENIED' });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(
      updateEstablishment('e1', { paymentReminderMessageTemplate: 'x' }),
    ).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });

    transport.setHandler(() => ({ error: 'network' }));
    await expect(
      updateEstablishment('e1', { paymentReminderMessageTemplate: 'x' }),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it.each([200, 401, 403])('descarta un resultado %s de creación tras cambiar de cuenta', async (status) => {
    let sendReply!: (reply: TransportReply) => void;
    const reply = new Promise<TransportReply>((resolve) => { sendReply = resolve; });
    let markSent!: () => void;
    const sent = new Promise<void>((resolve) => { markSent = resolve; });
    let userId = 'first';
    transport.setHandler(({ url, method }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: userId }, accessToken: userId },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      if (url === '/me/establishments' && method === 'get') return { status: 200, data: [] };
      if (url === '/me/establishments') {
        markSent();
        return reply;
      }
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    await login('first@example.test', 'password');
    try {
      const creation = createMyEstablishment(onboarding);
      const result = expect(creation).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      await sent;
      userId = 'second';
      await login('second@example.test', 'password');
      sendReply({ status, data: { code: 'CSRF_TOKEN_INVALID' } });
      await result;
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login', '/me/establishments', '/auth/login',
      ]);
      await fetchMyEstablishments();
      expect(transport.requests.at(-1)?.headers.get('Authorization')).toBe('Bearer second');
    } finally {
      await logout();
    }
  });

  it('descarta un 401 si la cuenta cambia mientras espera el refresh', async () => {
    let finishRefresh!: (reply: TransportReply) => void;
    const refresh = new Promise<TransportReply>((resolve) => { finishRefresh = resolve; });
    let markRefreshing!: () => void;
    const refreshing = new Promise<void>((resolve) => { markRefreshing = resolve; });
    let userId = 'first';
    transport.setHandler(({ url, method }) => {
      switch (url) {
        case '/auth/login':
          return {
            status: 200,
            data: { user: { ...PREVIEW_USER, id: userId }, accessToken: userId },
          };
        case '/auth/csrf':
          return { status: 200, data: { csrfToken: 'csrf' } };
        case '/auth/refresh':
          markRefreshing();
          return refresh;
        case '/auth/logout':
          return { status: 204 };
        case '/me/establishments':
          return method === 'post' ? { status: 401 } : { status: 200, data: [] };
        default:
          throw new Error(`Solicitud inesperada: ${url}`);
      }
    });

    await login('first@example.test', 'password');
    try {
      const result = expect(createMyEstablishment(onboarding)).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      await refreshing;
      userId = 'second';
      await login('second@example.test', 'password');
      finishRefresh({ status: 401 });
      await result;
      await fetchMyEstablishments();
      expect(transport.requests.at(-1)?.headers.get('Authorization')).toBe('Bearer second');
      expect(transport.requests.filter(({ method, url }) =>
        method === 'post' && url === '/me/establishments',
      )).toHaveLength(1);
    } finally {
      await logout();
    }
  });

  it('no guarda el PATCH de la sede bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => updateEstablishment('e1', { primaryColor: '#082b55' }),
      { url: '/establishments/e1', method: 'patch' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(urls.filter((url) => url === '/establishments/e1')).toHaveLength(1);
  });

  it('rota la llave por su endpoint propio', async () => {
    await rotateTransferKey('e1', 'llave-nueva');

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/transfer-key');
    expect(request.method).toBe('put');
    expect(request.data).toBe(JSON.stringify({ transferKey: 'llave-nueva' }));
  });

  it('no rota la llave bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => rotateTransferKey('e1', 'llave-nueva'),
      { url: '/establishments/e1/transfer-key', method: 'put' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/e1/transfer-key'),
    ).toHaveLength(1);
  });
});

describe('apiMessage', () => {
  it('prioriza copy de acceso y luego el mensaje del servidor', () => {
    expect(
      apiMessage(new ApiError(401, { status: 401, code: 'X', message: 'raw' })),
    ).not.toBe('raw');
    expect(
      apiMessage(new ApiError(404, { status: 404, code: 'X', message: 'no existe' })),
    ).toBe('no existe');
    expect(apiMessage(new Error('fail'))).toMatch(/No pudimos completar/);
  });
});
