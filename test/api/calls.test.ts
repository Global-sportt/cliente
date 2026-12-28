/** @vitest-environment jsdom */
import {
  sampleData,
  summary,
  detail,
  failure,
  makeArchivedNormalizeCall,
  makeCallInput,
  makeCallPageInput,
  makeCallPageInput2,
  makeHttp200Items,
  makeCallsInput,
  makeHttp201Detail,
  mockBookingId,
  makeCallInput2,
  makeHttp200Response,
  mockJoinCall,
  makeCallFullError,
  makeCodes,
  makeErrorError,
  makeHttp200Detail,
  mockFetchCall,
  makeHttp200Id,
  makeCases,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  mockEmail2,
  makeCallInput3,
} from './mocks/calls.mock';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError, login, logout } from '../../src/api/client';
import {
  callErrorMessage,
  callKeys,
  createCall,
  fetchCall,
  fetchCalls,
  joinCall,
  normalizeCall,
  normalizeCallPage,
} from '../../src/api/calls';
import { installTransport } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('convocatorias: contrato', () => {
  it('normaliza el listado sin datos personales', () => {
    const call = normalizeCall(summary);

    expect(call).toEqual(summary);
    expect(call).not.toHaveProperty('bookingId');
    expect(call).not.toHaveProperty('participants');
  });

  it('normaliza el detalle con adhesiones', () => {
    const call = normalizeCall(detail);

    expect(call?.participants).toEqual([
      { userId: 'player-2', joinedAt: '2026-12-10T11:00:00.000Z' },
    ]);
    expect(call?.bookingId).toBe('booking-1');
  });

  it('descarta una fila con estado desconocido', () => {
    expect(normalizeCall(makeArchivedNormalizeCall())).toBeNull();
    expect(normalizeCall(makeCallInput())).toBeNull();
  });

  it('acepta la página con cursor y un array suelto', () => {
    expect(
      normalizeCallPage(makeCallPageInput()),
    ).toEqual({ items: [summary], nextCursor: 'c-2', hasMore: true });
    expect(normalizeCallPage([summary])).toEqual({
      items: [summary],
      nextCursor: null,
      hasMore: false,
    });
    expect(() => normalizeCallPage(makeCallPageInput2())).toThrow(
      /listado de convocatorias inválido/,
    );
  });
});

describe('convocatorias: transporte', () => {
  it('lista con limit y cursor', async () => {
    transport = installTransport(() => (makeHttp200Items()));

    const page = await fetchCalls(makeCallsInput());

    expect(page.items).toHaveLength(1);
    expect(transport.requests[0]?.url).toBe('/calls');
    expect(transport.requests[0]?.params).toEqual({
      limit: 50,
      cursor: undefined,
      establishmentId: undefined,
    });
  });

  it('lanza la convocatoria de una reserva propia', async () => {
    transport = installTransport(() => (makeHttp201Detail()));

    const created = await createCall(mockBookingId, makeCallInput2());

    expect(created.id).toBe('call-1');
    expect(transport.requests[0]).toMatchObject({
      url: '/me/bookings/booking-1/call',
      method: 'post',
    });
    expect(JSON.parse(String(transport.requests[0]?.data))).toEqual({
      description: detail.description,
      slots: 2,
    });
  });

  it('se adhiere con POST y devuelve el objeto actualizado', async () => {
    transport = installTransport(() => (makeHttp200Response()));

    const updated = await joinCall(mockJoinCall);

    expect(updated.joinedCount).toBe(1);
    expect(transport.requests[0]).toMatchObject({
      url: '/calls/call-1/join',
      method: 'post',
    });
  });

  it('propaga el 409 de una convocatoria llena', async () => {
    transport = installTransport(() => (makeCallFullError()));

    await expect(joinCall(mockJoinCall)).rejects.toMatchObject({
      status: 409,
      code: 'CALL_FULL',
    });
  });
});

describe('convocatorias: copy de errores', () => {
  it('traduce los códigos conocidos', () => {
    const codes: Array<[string, string]> = makeCodes();

    for (const [code, expected] of codes) {
      expect(
        callErrorMessage(
          new ApiError(409, { status: 409, code, message: sampleData.message }),
          sampleData.join,
        ),
      ).toContain(expected);
    }
  });

  it('no filtra el texto crudo de un 5xx', () => {
    expect(
      callErrorMessage(
        new ApiError(502, makeErrorError()),
        sampleData.list,
      ),
    ).toBe('El servidor no respondió correctamente. Intenta de nuevo en unos minutos.');
  });

  it('usa una frase propia para fallos desconocidos', () => {
    expect(callErrorMessage(new Error('x'), sampleData.create)).toBe(
      'No pudimos completar la solicitud. Intenta de nuevo.',
    );
  });
});

describe('convocatorias: detalle y claves de caché', () => {
  it('consulta el detalle con el id codificado', async () => {
    transport = installTransport(() => (makeHttp200Detail()));

    const call = await fetchCall(mockFetchCall);

    expect(transport.requests[0].url).toBe('/calls/call%2F1');
    expect(call.id).toBe('call-1');
  });

  it('rechaza un detalle sin los campos mínimos', async () => {
    transport = installTransport(() => (makeHttp200Id()));

    await expect(fetchCall(mockJoinCall)).rejects.toMatchObject({
      status: 502,
      problem: { code: 'CALL_CONTRACT_INVALID' },
    });
  });

  it('la clave por reserva incluye la reserva', () => {
    expect(callKeys.byBooking(mockBookingId)).toEqual(['calls', 'booking', 'booking-1']);
    expect(callKeys.list()).toEqual(['calls', 'list']);
    expect(callKeys.detail(mockJoinCall)).toEqual(['calls', 'detail', 'call-1']);
  });

  it('traduce cada código de negocio del API', () => {
    const cases: Array<[string, string]> = makeCases();
    for (const [code, expected] of cases) {
      expect(callErrorMessage(failure(sampleData.failureValue, code), sampleData.join)).toContain(expected);
    }
  });

  it('separa el 403 del listado y de las acciones', () => {
    expect(callErrorMessage(failure(sampleData.failureValue2, sampleData.permissionDenied), sampleData.list)).toContain(
      'ver las convocatorias',
    );
    expect(callErrorMessage(failure(sampleData.failureValue2, sampleData.permissionDenied), sampleData.join)).toContain(
      'esta acción',
    );
  });

  it('sin conexión, 401 y 5xx tienen frases propias', () => {
    expect(callErrorMessage(failure(sampleData.zero, sampleData.network), sampleData.list)).toContain('conectar');
    expect(callErrorMessage(failure(sampleData.failureValue3, sampleData.unauthorized), sampleData.list)).toContain(
      'sesión expiró',
    );
    expect(callErrorMessage(failure(sampleData.failureValue4, sampleData.badGateway), sampleData.create)).toContain(
      'servidor',
    );
    expect(callErrorMessage(failure(sampleData.failureValue5, sampleData.teapot), sampleData.create)).toBe(
      'No pudimos completar la solicitud. Intenta de nuevo.',
    );
  });
});

describe('convocatorias: sesión', () => {
  it('no lanza la convocatoria si la cuenta cambió mientras la API responde', async () => {
    let account = 'first';
    transport = installTransport(async ({ url, method }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: account }, accessToken: account },
        };
      }
      if (path === '/auth/logout') return makeHttp204Response();
      if (path === '/me/bookings/booking-1/call' && method === 'post') {
        account = 'second';
        await login(mockEmail, mockPassword);
        return makeHttp201Detail();
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail2, mockPassword);
    try {
      await expect(
        createCall(mockBookingId, makeCallInput3()),
      ).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/me/bookings/booking-1/call',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });
});
