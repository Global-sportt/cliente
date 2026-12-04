/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approveBookingNotice,
  denyBookingNotice,
  fetchBookingNotices,
} from './bookingNotices';
import { installTransport } from './testTransport';

const notice = {
  id: 'notice-1',
  status: 'delivered' as const,
  attempts: 1,
  failureReason: null,
  nextAttemptAt: null,
  establishmentId: 'est-1',
  bookingId: 'bk-1',
  bookingPublicCode: 'BK-1',
  space: { id: 'space-1', name: 'Cancha 1' },
  client: { id: 'player-1', displayName: 'Ana' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  totalMinor: '4500000',
  currency: 'COP',
  paymentMethod: 'cash' as const,
  recipient: { role: 'staff' as const, status: 'delivered' as const },
  createdAt: '2026-12-04T19:00:00.000Z',
};

const booking = {
  id: 'bk-1',
  publicCode: 'BK-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-04T19:00:00.000Z',
  updatedAt: '2026-12-04T19:05:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

describe('bookingNotices API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', {
      cookie: 'reservas_csrf=csrf-1',
    });
    transport = installTransport(() => ({ status: 200, data: [] }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('lista los avisos de la sede con el límite pedido', async () => {
    transport.setHandler(() => ({ status: 200, data: [notice] }));

    await expect(fetchBookingNotices('est-1', 25)).resolves.toEqual([notice]);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/booking-notices');
    expect(request.method).toBe('get');
    expect(request.params).toEqual({ limit: 25 });
  });

  it('aprueba la reserva del aviso con CSRF y sin cuerpo extra', async () => {
    transport.setHandler(() => ({ status: 200, data: booking }));

    await expect(approveBookingNotice('est-1', 'bk-1')).resolves.toEqual(booking);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/approve');
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
    expect(request.data).toBe('{}');
  });

  it('deniega la reserva del aviso con CSRF', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...booking, status: 'cancelled' },
    }));

    const result = await denyBookingNotice('est-1', 'bk-1');

    expect(result.status).toBe('cancelled');
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/bookings/bk-1/deny');
    expect(request.method).toBe('post');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-1');
  });

  it('normaliza el 409 de una reserva que ya cambió de estado', async () => {
    transport.setHandler(() => ({
      status: 409,
      data: {
        status: 409,
        code: 'INVALID_STATE',
        message: 'La reserva cambió de estado; recarga e intenta de nuevo.',
      },
    }));

    await expect(approveBookingNotice('est-1', 'bk-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'INVALID_STATE',
    });
  });
});
