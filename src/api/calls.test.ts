/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './client';
import {
  callErrorMessage,
  createCall,
  fetchCalls,
  joinCall,
  normalizeCall,
  normalizeCallPage,
} from './calls';
import { installTransport } from './testTransport';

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
