import { describe, expect, it } from 'vitest';
import type { Booking, EstablishmentCustomer } from '../api/venue';
import type { CourtItem } from './model';
import { filterMovements, movementRows, recaudoSummary } from './exportMovements';

const courts = [
  {
    id: 'space-1',
    name: 'Cancha Fútbol 5',
    slug: 'futbol-5',
    sport: 'futbol5',
    surface: 'sintetica',
    priceMinor: '9000000',
  },
] as unknown as CourtItem[];

const customers = [
  {
    id: 'player-1',
    displayName: 'Daniela Restrepo',
    email: 'daniela@mock.test',
    bookingsCount: 12,
    lastBookingAt: '2026-12-05T18:00:00.000Z',
  },
] as EstablishmentCustomer[];

function booking(overrides: Partial<Booking>): Booking {
  return {
    id: 'b-1',
    publicCode: 'MCK-000001',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: 'player-1',
    createdByUserId: 'user-1',
    startsAt: '2026-12-05T23:30:00.000Z',
    endsAt: '2026-12-06T00:30:00.000Z',
    status: 'confirmed',
    paymentMethod: 'cash',
    totalMinor: '9000000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  } as Booking;
}

describe('movementRows', () => {
  it('convierte a fecha y hora locales de la sede', () => {
    const [row] = movementRows([booking({})], courts, customers, 'America/Bogota');
    expect(row).toMatchObject({
      date: '2026-12-05',
      time: '18:30',
      court: 'Cancha Fútbol 5',
      client: 'Daniela Restrepo',
      status: 'Confirmada',
      payment: 'Efectivo',
      amount: 90000,
      currency: 'COP',
      code: 'MCK-000001',
    });
  });

  it('ordena de la reserva más reciente a la más antigua', () => {
    const rows = movementRows(
      [
        booking({ id: 'old', code: 'MCK-1', startsAt: '2026-12-01T15:00:00.000Z' } as Partial<Booking>),
        booking({ id: 'new', startsAt: '2026-12-09T15:00:00.000Z' }),
      ],
      courts,
      customers,
      'America/Bogota',
    );
    expect(rows[0]?.code).toBe('MCK-000001');
    expect(rows[0]?.date).toBe('2026-12-09');
  });

  it('usa un nombre genérico si el jugador no está en la lista', () => {
    const [row] = movementRows(
      [booking({ playerId: 'player-x' })],
      courts,
      customers,
      'America/Bogota',
    );
    expect(row?.client).toBe('Jugador');
  });

  it('exporta 38 movimientos que suman 2.410.000 (caso Recaudo)', () => {
    const rows = Array.from({ length: 38 }, (_, index) =>
      booking({
        id: `b-${index}`,
        publicCode: `MCK-${1000 + index}`,
        totalMinor: index < 25 ? '6000000' : '7000000',
      }),
    );

    expect(movementRows(rows, courts, customers, 'America/Bogota')).toHaveLength(38);
    expect(recaudoSummary(rows).total).toBe(2_410_000);
  });

  it('filtra por fecha, pago y estado combinados', () => {
    const rows = movementRows(
      [
        booking({
          id: 'a',
          publicCode: 'A',
          startsAt: '2026-12-05T15:00:00.000Z',
          paymentMethod: 'cash',
          status: 'confirmed',
        }),
        booking({
          id: 'b',
          publicCode: 'B',
          startsAt: '2026-12-05T16:00:00.000Z',
          paymentMethod: 'cash',
          status: 'cancelled',
        }),
        booking({
          id: 'c',
          publicCode: 'C',
          startsAt: '2026-12-05T17:00:00.000Z',
          paymentMethod: 'card',
          status: 'confirmed',
        }),
        booking({
          id: 'd',
          publicCode: 'D',
          startsAt: '2026-12-06T15:00:00.000Z',
          paymentMethod: 'cash',
          status: 'confirmed',
        }),
      ],
      courts,
      customers,
      'America/Bogota',
    );

    expect(
      filterMovements(rows, { date: '2026-12-05', payment: 'cash', status: 'confirmed' }).map(
        (row) => row.code,
      ),
    ).toEqual(['A']);
    expect(filterMovements(rows, { payment: 'card' }).map((row) => row.code)).toEqual(['C']);
    expect(filterMovements(rows, { status: 'cancelled' }).map((row) => row.code)).toEqual(['B']);
  });

  it('devuelve vacío si la fecha no tiene movimientos', () => {
    const rows = movementRows([booking({})], courts, customers, 'America/Bogota');
    expect(filterMovements(rows, { date: '2026-12-07' })).toEqual([]);
  });
});
