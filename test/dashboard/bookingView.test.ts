import {
  sampleData,
  booking,
  courts,
  mockEmail,
  makeCancelledMonthSummary,
  mockMonthSummary,
  makeCancelledMonthSummary2,
  mockMonthSummary2,
  makeMonthSummary,
  makeMonthSummary2,
} from './mocks/bookingView.mock';
import { describe, expect, it } from 'vitest';

import { personName, toBookingView, monthSummary } from '../../src/dashboard/bookingView';

describe('bookingView', () => {
  it('personName prioriza displayName, correo y fallback', () => {
    expect(personName(sampleData.ana, undefined, sampleData.x)).toBe('Ana');
    expect(personName(null, mockEmail, sampleData.x)).toBe('a@b.co');
    expect(personName(sampleData.emptyText, undefined, sampleData.jugador)).toBe('Jugador');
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
      makeCancelledMonthSummary(),
      sampleData.americaBogota,
      mockMonthSummary,
      sampleData.currencyCOP,
    );
    expect(summary.reservations).toBe(1);
    expect(summary.income).toBe(5000000n);
  });

  it('monthSummary cuenta canceladas sin sumar ingresos', () => {
    const summary = monthSummary(
      makeCancelledMonthSummary2(),
      sampleData.americaBogota,
      mockMonthSummary2,
      sampleData.currencyCOP,
    );
    expect(summary.reservations).toBe(2);
    expect(summary.income).toBe(5000000n);
  });

  it('monthSummary no suma en los ingresos una reserva de otra moneda', () => {
    const summary = monthSummary(
      makeMonthSummary(),
      sampleData.americaBogota,
      mockMonthSummary,
      sampleData.currencyCOP,
    );
    expect(summary.reservations).toBe(2);
    expect(summary.income).toBe(5000000n);
  });

  it('monthSummary respeta la zona horaria de la sede', () => {
    const summary = monthSummary(
      makeMonthSummary2(),
      sampleData.americaBogota,
      mockMonthSummary2,
      sampleData.currencyCOP,
    );
    expect(summary.reservations).toBe(0);
    expect(summary.income).toBe(0n);
  });
});