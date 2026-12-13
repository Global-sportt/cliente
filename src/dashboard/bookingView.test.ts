import { describe, expect, it } from 'vitest';
import type { Booking } from '../api/venue';
import type { CourtItem } from './model';
import { personName, toBookingView, monthSummary } from './bookingView';

const booking: Booking = {
  id: 'b1',
  publicCode: 'GS-001',
  establishmentId: 'e1',
  spaceId: 'court-1',
  playerId: 'p1',
  createdByUserId: 'u-staff',
  startsAt: '2026-03-01T15:00:00.000Z',
  endsAt: '2026-03-01T16:00:00.000Z',
  status: 'confirmed',
  paymentMethod: 'card',
  totalMinor: '5000000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '',
  updatedAt: '',
};

const courts: CourtItem[] = [
  {
    id: 'court-1',
    establishmentId: 'e1',
    name: 'Cancha 1',
    status: 'active',
    image: '',
    href: '/panel/e1/espacios',
    sport: 'tenis',
  },
];

describe('bookingView', () => {
  it('personName prioriza displayName, correo y fallback', () => {
    expect(personName(' Ana ', undefined, 'X')).toBe('Ana');
    expect(personName(null, 'a@b.co', 'X')).toBe('a@b.co');
    expect(personName('', undefined, 'Jugador')).toBe('Jugador');
  });

  it('toBookingView mapea cancha, cliente y etiquetas', () => {
    const view = toBookingView(
      booking,
      'America/Bogota',
      courts,
      [
        {
          id: 'p1',
          displayName: 'Carlos',
          email: 'c@test.co',
          phone: null,
          bookingsCount: 1,
          lastBookingAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      [
        {
          id: 'm1',
          userId: 'u-staff',
          establishmentId: 'e1',
          status: 'active',
          user: { email: 'staff@test.co', displayName: 'Recepción' },
          groups: [{ slug: 'staff', name: 'Staff' }],
        },
      ],
      '$50.000',
    );

    expect(view.court).toBe('Cancha 1');
    expect(view.client).toBe('Carlos');
    expect(view.administrator).toBe('Recepción');
    expect(view.statusLabel).toBe('Confirmada');
    expect(view.sport).toBe('tenis');
    expect(view.priceLabel).toBe('$50.000');
  });

  it('monthSummary agrega reservas e ingresos del mes', () => {
    const summary = monthSummary(
      [
        booking,
        { ...booking, id: 'b2', startsAt: '2026-02-28T12:00:00.000Z', status: 'cancelled' },
      ],
      'America/Bogota',
      '2026-03-01',
      'COP',
    );
    expect(summary.reservations).toBe(1);
    expect(summary.income).toBe(5000000n);
  });

  it('monthSummary cuenta canceladas sin sumar ingresos', () => {
    const summary = monthSummary(
      [
        booking,
        {
          ...booking,
          id: 'b-cancelled',
          startsAt: '2026-03-10T15:00:00.000Z',
          status: 'cancelled',
        },
      ],
      'America/Bogota',
      '2026-03-15',
      'COP',
    );
    expect(summary.reservations).toBe(2);
    expect(summary.income).toBe(5000000n);
  });

  it('monthSummary no suma en los ingresos una reserva de otra moneda', () => {
    const summary = monthSummary(
      [
        booking,
        // Cobrada en otra moneda: cuenta como reserva, no como ingreso en COP.
        { ...booking, id: 'b-usd', totalMinor: '900000', currency: 'USD' },
      ],
      'America/Bogota',
      '2026-03-01',
      'COP',
    );
    expect(summary.reservations).toBe(2);
    expect(summary.income).toBe(5000000n);
  });

  it('monthSummary respeta la zona horaria de la sede', () => {
    const summary = monthSummary(
      [
        {
          ...booking,
          id: 'b-feb',
          startsAt: '2026-03-01T02:00:00.000Z',
          endsAt: '2026-03-01T03:00:00.000Z',
        },
      ],
      'America/Bogota',
      '2026-03-15',
      'COP',
    );
    expect(summary.reservations).toBe(0);
    expect(summary.income).toBe(0n);
  });
});