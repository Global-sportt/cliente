import {
  sampleData,
  onboarding,
  makeXError,
  makeTenantForbiddenError,
  makePermissionDeniedError,
  makeCapabilityDeniedError,
  makeXError2,
  makeShiftOverrideForbiddenError,
  makeHttp200Response,
  mockFetchEstablishment,
  mockFetchSpaceAvailability,
  mockFetchSpaceAvailability2,
  makeActiveCreateSpace,
  makeSpaceInput,
  makeEstablishmentInput,
  makeEstablishmentInput2,
  makePermissionDeniedError2,
  makeEstablishmentInput3,
  makeTimeoutError,
  makeNetworkError,
  makeCases,
  makeHttp204Response,
  makeHttp200Response2,
  mockEmail,
  mockPassword,
  mockEmail2,
  makeCsrfTokenInvalidError,
  makeHttp200CsrfToken,
  makeHttp401Response,
  makeEstablishmentInput4,
  makeRunLateSessionSwitch,
  makeRunLateSessionSwitch2,
  makeXError3,
  makeXError4,
} from './mocks/establishments.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout } from '../../src/api/client';
import {
  accessErrorMessage,
  apiMessage,
  createSpace,
  createMyEstablishment,
  fetchAdminEstablishments,
  fetchEstablishment,
  fetchMyEstablishments,
  fetchPublicEstablishment,
  fetchSpaceAvailability,
  fetchSpaces,
  rotateTransferKey,
  updateAdminEstablishmentStatus,
  updateEstablishment,
  updateSpace,
} from '../../src/api/establishments';
import { installTransport, runLateSessionSwitch, type TransportReply } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

describe('accessErrorMessage', () => {
  it('mapea 401 y 403 de tenant', () => {
    expect(
      accessErrorMessage(new ApiError(401, makeXError())),
    ).toMatch(/sesión expiró/i);
    expect(
      accessErrorMessage(
        new ApiError(403, makeTenantForbiddenError()),
      ),
    ).toMatch(/membresía activa/);
    expect(
      accessErrorMessage(
        new ApiError(403, makePermissionDeniedError()),
      ),
    ).toMatch(/tu rol no tiene permiso/i);
    expect(
      accessErrorMessage(
        new ApiError(403, makeCapabilityDeniedError()),
      ),
    ).toMatch(/plan de esta sede no incluye/i);
  });

  it('devuelve null para otros errores y conserva el 403 específico del dominio', () => {
    expect(accessErrorMessage(new Error('x'))).toBeNull();
    expect(accessErrorMessage(new ApiError(500, makeXError2()))).toBeNull();
    expect(
      accessErrorMessage(
        new ApiError(403, makeShiftOverrideForbiddenError()),
      ),
    ).toBeNull();
  });
});

let transport: ReturnType<typeof installTransport>;

describe('establishments API client', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => (makeHttp200Response()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consume el cliente Axios con params y data', async () => {
    await fetchMyEstablishments();
    expect(transport.requests.at(-1)!.url).toBe('/me/establishments');

    await fetchEstablishment(mockFetchEstablishment);
    expect(transport.requests.at(-1)!.url).toBe('/establishments/e1');

    await fetchSpaces(mockFetchEstablishment);
    expect(transport.requests.at(-1)!.url).toBe('/establishments/e1/spaces');

    await fetchSpaceAvailability(mockFetchEstablishment, mockFetchSpaceAvailability, mockFetchSpaceAvailability2);
    let request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces/s1/availability');
    expect(request.params).toEqual({ date: '2026-02-01' });

    await createSpace(mockFetchEstablishment, makeActiveCreateSpace());
    request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces');
    expect(request.method).toBe('post');

    await updateSpace(mockFetchEstablishment, mockFetchSpaceAvailability, makeSpaceInput());
    request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces/s1');
    expect(request.method).toBe('patch');
    expect(request.data).toBe('{"name":"Nueva"}');
  });

  it('fetchPublicEstablishment devuelve la moneda del perfil público', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        name: 'Sede Norte',
        slug: 'sede-norte',
        timezone: 'America/Bogota',
        currency: 'USD',
        address: null,
        city: null,
        contactPhone: null,
        contactEmail: null,
        cancellationPolicy: null,
        usagePolicy: null,
        rules: null,
      },
    }));

    const profile = await fetchPublicEstablishment('sede-norte');

    expect(transport.requests.at(-1)!.url).toBe('/public/establishments/sede-norte');
    expect(profile.currency).toBe('USD');
  });

  it('updateEstablishment envía logo, banner y colores del branding', async () => {
    await updateEstablishment(mockFetchEstablishment, makeEstablishmentInput());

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
    await updateEstablishment(mockFetchEstablishment, makeEstablishmentInput2());
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1');
    expect(request.method).toBe('patch');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-update');
    expect(request.data).toBe('{"paymentReminderMessageTemplate":"Hola {{codigo}}"}');

    transport.setHandler(() => (makePermissionDeniedError2()));
    await expect(
      updateEstablishment(mockFetchEstablishment, makeEstablishmentInput3()),
    ).rejects.toMatchObject({ status: 403, code: 'PERMISSION_DENIED' });

    transport.setHandler(() => (makeTimeoutError()));
    await expect(
      updateEstablishment(mockFetchEstablishment, makeEstablishmentInput3()),
    ).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });

    transport.setHandler(() => (makeNetworkError()));
    await expect(
      updateEstablishment(mockFetchEstablishment, makeEstablishmentInput3()),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it.each(makeCases())('descarta un resultado %s de creación tras cambiar de cuenta', async (status) => {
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
      if (url === '/auth/logout') return makeHttp204Response();
      if (url === '/me/establishments' && method === 'get') return makeHttp200Response2();
      if (url === '/me/establishments') {
        markSent();
        return reply;
      }
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    await login(mockEmail, mockPassword);
    try {
      const creation = createMyEstablishment(onboarding);
      const result = expect(creation).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      await sent;
      userId = 'second';
      await login(mockEmail2, mockPassword);
      sendReply({ status, data: makeCsrfTokenInvalidError() });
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
          return makeHttp200CsrfToken();
        case '/auth/refresh':
          markRefreshing();
          return refresh;
        case '/auth/logout':
          return makeHttp204Response();
        case '/me/establishments':
          return method === 'post' ? makeHttp401Response() : makeHttp200Response2();
        default:
          throw new Error(`Solicitud inesperada: ${url}`);
      }
    });

    await login(mockEmail, mockPassword);
    try {
      const result = expect(createMyEstablishment(onboarding)).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      await refreshing;
      userId = 'second';
      await login(mockEmail2, mockPassword);
      finishRefresh(makeHttp401Response());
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
      () => updateEstablishment(mockFetchEstablishment, makeEstablishmentInput4()),
      makeRunLateSessionSwitch(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(urls.filter((url) => url === '/establishments/e1')).toHaveLength(1);
  });

  it('rota la llave por su endpoint propio', async () => {
    await rotateTransferKey(sampleData.e1Id, sampleData.llaveNueva);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/transfer-key');
    expect(request.method).toBe('put');
    expect(request.data).toBe(JSON.stringify({ transferKey: 'llave-nueva' }));
  });

  it('no rota la llave bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => rotateTransferKey(sampleData.e1Id, sampleData.llaveNueva),
      makeRunLateSessionSwitch2(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/e1/transfer-key'),
    ).toHaveLength(1);
  });

  it('lista las sedes de plataforma para el Maestro', async () => {
    await fetchAdminEstablishments();

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/admin/establishments');
    expect(request.method).toBe('get');
  });

  it('cambia el estado de una sede por el endpoint de plataforma', async () => {
    await updateAdminEstablishmentStatus('e1', 'suspended');

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/admin/establishments/e1/status');
    expect(request.method).toBe('patch');
    expect(request.data).toBe(JSON.stringify({ status: 'suspended' }));
  });

  it('devuelve la sede actualizada que responde el cambio de estado', async () => {
    const updated = { id: 'e1', name: 'Sede Norte', status: 'suspended' };
    transport.setHandler(() => ({ status: 200, data: updated }));

    await expect(
      updateAdminEstablishmentStatus('e1', 'suspended'),
    ).resolves.toEqual(updated);
  });

  it('trata un 204 sin cuerpo como cambio aplicado sin detalle', async () => {
    transport.setHandler(() => makeHttp204Response());

    await expect(
      updateAdminEstablishmentStatus('e1', 'suspended'),
    ).resolves.toBeNull();
  });

  it('renueva la sesión una vez y reintenta el cambio de estado con su CSRF', async () => {
    document.cookie = 'reservas_csrf=csrf-status';
    const updated = { id: 'e1', name: 'Sede Norte', status: 'suspended' };
    let patchCalls = 0;
    transport.setHandler((config) => {
      if (config.url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: 'first' }, accessToken: 'first' },
        };
      }
      if (config.url === '/auth/logout') return makeHttp204Response();
      if (config.url === '/auth/refresh') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: 'first' }, accessToken: 'first-2' },
        };
      }
      if (config.url === '/admin/establishments/e1/status') {
        patchCalls += 1;
        if (patchCalls === 1) {
          return {
            status: 401,
            data: { status: 401, code: 'UNAUTHENTICATED', message: 'Sesión vencida' },
          };
        }
        return { status: 200, data: updated };
      }
      throw new Error(`Solicitud inesperada: ${config.url}`);
    });

    await login(mockEmail, mockPassword);
    try {
      await expect(
        updateAdminEstablishmentStatus('e1', 'suspended'),
      ).resolves.toEqual(updated);
      expect(patchCalls).toBe(2);
      expect(
        transport.requests.filter(({ url }) => url === '/auth/refresh'),
      ).toHaveLength(1);
      const patches = transport.requests.filter(
        ({ url }) => url === '/admin/establishments/e1/status',
      );
      expect(patches).toHaveLength(2);
      expect(patches.map(({ headers }) => headers.get('X-CSRF-Token'))).toEqual([
        'csrf-status',
        'csrf-status',
      ]);
    } finally {
      await logout();
    }
  });
});

describe('apiMessage', () => {
  it('prioriza copy de acceso y luego el mensaje del servidor', () => {
    expect(
      apiMessage(new ApiError(401, makeXError3())),
    ).not.toBe('raw');
    expect(
      apiMessage(new ApiError(404, makeXError4())),
    ).toBe('no existe');
    expect(apiMessage(new Error('fail'))).toMatch(/No pudimos completar/);
  });
});
