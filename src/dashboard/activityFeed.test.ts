import { describe, expect, it } from 'vitest';
import type { Booking } from '../api/venue';
import {
  buildActivityFeed,
  formatRelativeTime,
  type ActivityVenue,
} from './activityFeed';

function booking(patch: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    publicCode: 'GS-001',
    establishmentId: 'e1',
    spaceId: 's1',
    playerId: 'p1',
    createdByUserId: 'u1',
    startsAt: '2026-12-10T15:00:00.000Z',
    endsAt: '2026-12-10T16:00:00.000Z',
    status: 'confirmed',
    paymentMethod: 'card',
    totalMinor: '150000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

function venue(patch: Partial<ActivityVenue> = {}): ActivityVenue {
  return {
    id: 'e1',
    name: 'Sede Norte',
    spaces: [
      { id: 's1', name: 'Cancha 1' },
      { id: 's2', name: 'Cancha 2' },
    ],
    bookings: [],
    ...patch,
  };
}

describe('buildActivityFeed', () => {
  it('ordena por fecha y limita el resultado', () => {
    const feed = buildActivityFeed(
      [
        venue({
          bookings: [
            booking({ id: 'old', createdAt: '2026-12-01T08:00:00.000Z' }),
            booking({
              id: 'new',
              createdAt: '2026-12-03T08:00:00.000Z',
              spaceId: 's2',
            }),
            booking({ id: 'mid', createdAt: '2026-12-02T08:00:00.000Z' }),
          ],
        }),
      ],
      2,
    );

    expect(feed.map((item) => item.id)).toEqual(['new:created', 'mid:created']);
    expect(feed[0].title).toBe('Nueva reserva en Cancha 2');
  });

  it('añade la cancelación con la fecha de actualización', () => {
    const feed = buildActivityFeed([
      venue({
        bookings: [
          booking({
            id: 'cancel',
            status: 'cancelled',
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-04T09:00:00.000Z',
          }),
        ],
      }),
    ]);

    expect(feed.map((item) => item.kind)).toEqual(['cancelled', 'booking']);
    expect(feed[0].title).toBe('Se canceló una reserva en Cancha 1');
  });

  it('agrega la sede para no confundir canchas homónimas', () => {
    const feed = buildActivityFeed([
      venue({ id: 'e1', name: 'Sede Norte', bookings: [booking({ id: 'a' })] }),
      venue({
        id: 'e2',
        name: 'Sede Sur',
        bookings: [booking({ id: 'b', createdAt: '2026-12-02T10:00:00.000Z' })],
      }),
    ]);

    expect(feed.map((item) => item.venue)).toEqual(['Sede Sur', 'Sede Norte']);
  });

  it('usa un texto neutro cuando la cancha no está cargada', () => {
    const feed = buildActivityFeed([
      venue({
        spaces: [],
        bookings: [booking({ id: 'x', spaceId: 'desconocida' })],
      }),
    ]);

    expect(feed[0].title).toBe('Nueva reserva en una cancha');
  });

  it('sin reservas devuelve una lista vacía', () => {
    expect(buildActivityFeed([venue()])).toEqual([]);
  });

  it('un límite negativo no rompe la lista', () => {
    expect(
      buildActivityFeed([venue({ bookings: [booking()] })], -1),
    ).toEqual([]);
  });
});

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-05T12:00:00.000Z');

  it('describe minutos, horas y días', () => {
    expect(formatRelativeTime('2026-12-05T11:59:40.000Z', now)).toBe('Hace un momento');
    expect(formatRelativeTime('2026-12-05T11:45:00.000Z', now)).toBe('Hace 15 min');
    expect(formatRelativeTime('2026-12-05T10:00:00.000Z', now)).toBe('Hace 2 h');
    expect(formatRelativeTime('2026-12-04T12:00:00.000Z', now)).toBe('Ayer');
    expect(formatRelativeTime('2026-12-02T12:00:00.000Z', now)).toBe('Hace 3 días');
  });

  it('con más de un mes usa la fecha corta', () => {
    expect(formatRelativeTime('2026-10-01T12:00:00.000Z', now)).toMatch(/oct/);
  });

  it('una fecha futura o inválida no produce texto raro', () => {
    expect(formatRelativeTime('2026-12-06T12:00:00.000Z', now)).toBe('Ahora');
    expect(formatRelativeTime('no-es-fecha', now)).toBe('');
  });
});
