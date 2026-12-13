/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError, login, logout } from './client';
import {
  callErrorMessage,
  callKeys,
  createCall,
  fetchCall,
  fetchCalls,
  joinCall,
  normalizeCall,
  normalizeCallPage,
} from './calls';
import { installTransport } from './testTransport';
import { PREVIEW_USER } from '../auth/routePreview';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

const summary = {
  id: 'call-1',
  establishmentId: 'est-1',
  description: 'Faltan dos para el sábado.',
  slots: 2,
  status: 'open',
  joinedCount: 1,
  remainingSlots: 1,
  createdAt: '2026-12-10T10:00:00.000Z',
  joinedByMe: true,
  organizedByMe: false,
};

const detail = {
  id: 'call-1',
  establishmentId: 'est-1',
  bookingId: 'booking-1',
  createdByUserId: 'player-1',
  description: 'Faltan dos para el sábado.',
  slots: 2,
  status: 'open',
  joinedCount: 0,
  remainingSlots: 2,
  createdAt: '2026-12-10T10:00:00.000Z',
  participants: [{ userId: 'player-2', joinedAt: '2026-12-10T11:00:00.000Z' }],
};

function failure(status: number, code: string): ApiError {
  return new ApiError(status, { status, code, message: 'x' });
}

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
    expect(normalizeCall({ ...summary, status: 'archived' })).toBeNull();
    expect(normalizeCall({ ...summary, slots: '2' })).toBeNull();
  });

  it('acepta la página con cursor y un array suelto', () => {
    expect(
      normalizeCallPage({ items: [summary, null], nextCursor: 'c-2', hasMore: true }),
    ).toEqual({ items: [summary], nextCursor: 'c-2', hasMore: true });
    expect(normalizeCallPage([summary])).toEqual({
      items: [summary],
      nextCursor: null,
      hasMore: false,
    });
    expect(() => normalizeCallPage({ items: 'no' })).toThrow(
      /listado de convocatorias inválido/,
    );
  });
});

describe('convocatorias: transporte', () => {
  it('lista con limit y cursor', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: { items: [summary], nextCursor: null, hasMore: false },
    }));

    const page = await fetchCalls({ limit: 50 });

    expect(page.items).toHaveLength(1);
    expect(transport.requests[0]?.url).toBe('/calls');
    expect(transport.requests[0]?.params).toEqual({
      limit: 50,
      cursor: undefined,
      establishmentId: undefined,
    });
  });

  it('lanza la convocatoria de una reserva propia', async () => {
    transport = installTransport(() => ({ status: 201, data: detail }));

    const created = await createCall('booking-1', {
      description: detail.description,
      slots: 2,
    });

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
    transport = installTransport(() => ({
      status: 200,
      data: { ...detail, joinedCount: 1, remainingSlots: 1 },
    }));

    const updated = await joinCall('call-1');

    expect(updated.joinedCount).toBe(1);
    expect(transport.requests[0]).toMatchObject({
      url: '/calls/call-1/join',
      method: 'post',
    });
  });

  it('propaga el 409 de una convocatoria llena', async () => {
    transport = installTransport(() => ({
      status: 409,
      data: { status: 409, code: 'CALL_FULL', message: 'Sin cupos.' },
    }));

    await expect(joinCall('call-1')).rejects.toMatchObject({
      status: 409,
      code: 'CALL_FULL',
    });
  });
});

describe('convocatorias: copy de errores', () => {
  it('traduce los códigos conocidos', () => {
    const codes: Array<[string, string]> = [
      ['CALL_ALREADY_EXISTS', 'ya tiene una convocatoria'],
      ['CALL_BOOKING_NOT_CONFIRMED', 'reserva confirmada'],
      ['CALL_ALREADY_JOINED', 'Ya estás anotado'],
      ['CALL_FULL', 'Ya no quedan cupos'],
      ['CALL_ORGANIZER_CANNOT_JOIN', 'la lanzaste tú'],
      ['CAPABILITY_DENIED', 'no incluye convocatorias'],
    ];

    for (const [code, expected] of codes) {
      expect(
        callErrorMessage(
          new ApiError(409, { status: 409, code, message: 'x' }),
          'join',
        ),
      ).toContain(expected);
    }
  });

  it('no filtra el texto crudo de un 5xx', () => {
    expect(
      callErrorMessage(
        new ApiError(502, {
          status: 502,
          code: 'ERROR',
          message: 'Bad Gateway',
        }),
        'list',
      ),
    ).toBe('El servidor no respondió correctamente. Intenta de nuevo en unos minutos.');
  });

  it('usa una frase propia para fallos desconocidos', () => {
    expect(callErrorMessage(new Error('x'), 'create')).toBe(
      'No pudimos completar la solicitud. Intenta de nuevo.',
    );
  });
});

describe('convocatorias: detalle y claves de caché', () => {
  it('consulta el detalle con el id codificado', async () => {
    transport = installTransport(() => ({ status: 200, data: detail }));

    const call = await fetchCall('call/1');

    expect(transport.requests[0].url).toBe('/calls/call%2F1');
    expect(call.id).toBe('call-1');
  });

  it('rechaza un detalle sin los campos mínimos', async () => {
    transport = installTransport(() => ({ status: 200, data: { id: 'call-1' } }));

    await expect(fetchCall('call-1')).rejects.toMatchObject({
      status: 502,
      problem: { code: 'CALL_CONTRACT_INVALID' },
    });
  });

  it('la clave por reserva incluye la reserva', () => {
    expect(callKeys.byBooking('booking-1')).toEqual(['calls', 'booking', 'booking-1']);
    expect(callKeys.list()).toEqual(['calls', 'list']);
    expect(callKeys.detail('call-1')).toEqual(['calls', 'detail', 'call-1']);
  });

  it('traduce cada código de negocio del API', () => {
    const cases: Array<[string, string]> = [
      ['CAPABILITY_DENIED', 'plan'],
      ['CALL_ALREADY_EXISTS', 'ya tiene una convocatoria'],
      ['CALL_BOOKING_NOT_CONFIRMED', 'reserva confirmada'],
      ['BOOKING_NOT_FOUND', 'no está entre las tuyas'],
      ['CALL_ALREADY_JOINED', 'Ya estás anotado'],
      ['CALL_FULL', 'no quedan cupos'],
      ['CALL_NOT_OPEN', 'ya cerró'],
      ['CALL_ORGANIZER_CANNOT_JOIN', 'la lanzaste tú'],
      ['CALL_NOT_FOUND', 'ya no existe'],
      ['VALIDATION_ERROR', 'descripción y los cupos'],
    ];
    for (const [code, expected] of cases) {
      expect(callErrorMessage(failure(409, code), 'join')).toContain(expected);
    }
  });

  it('separa el 403 del listado y de las acciones', () => {
    expect(callErrorMessage(failure(403, 'PERMISSION_DENIED'), 'list')).toContain(
      'ver las convocatorias',
    );
    expect(callErrorMessage(failure(403, 'PERMISSION_DENIED'), 'join')).toContain(
      'esta acción',
    );
  });

  it('sin conexión, 401 y 5xx tienen frases propias', () => {
    expect(callErrorMessage(failure(0, 'NETWORK'), 'list')).toContain('conectar');
    expect(callErrorMessage(failure(401, 'UNAUTHORIZED'), 'list')).toContain(
      'sesión expiró',
    );
    expect(callErrorMessage(failure(502, 'BAD_GATEWAY'), 'create')).toContain(
      'servidor',
    );
    expect(callErrorMessage(failure(418, 'TEAPOT'), 'create')).toBe(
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
      if (path === '/auth/logout') return { status: 204 };
      if (path === '/me/bookings/booking-1/call' && method === 'post') {
        account = 'second';
        await login('second@example.test', 'password');
        return { status: 201, data: detail };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login('first@example.test', 'password');
    try {
      await expect(
        createCall('booking-1', { description: detail.description, slots: 2 }),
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
