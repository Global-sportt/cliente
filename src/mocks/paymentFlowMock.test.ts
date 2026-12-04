import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/venue';
import {
  MOCK_DEMO_BOOKING_ID,
  MOCK_ESTABLISHMENT_ID,
  MOCK_PLAYER_EMAIL,
  MOCK_PLAYER_ID,
  MOCK_PLAYER_PHONE,
  ensureDemoPendingBooking,
  mockGetBooking,
  mockGetBookingWithPlayerContact,
  mockRemoveBooking,
  mockCardPaymentStart,
  mockCreateBooking,
  mockSendPaymentLinkEmail,
  mockSendPaymentReminder,
  mockSetBookingStatus,
  mockSimulateCheckout,
  mockTenantBookings,
  resetPaymentFlowMock,
  setMockPayOutcome,
} from './paymentFlowMock';

const FOUR_HOURS = 4 * 60 * 60 * 1000;

describe('paymentFlowMock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
    resetPaymentFlowMock();
    mockTenantBookings(MOCK_ESTABLISHMENT_ID);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('expone correo y teléfono demo para la sede de vista previa', () => {
    const row = mockGetBookingWithPlayerContact(MOCK_DEMO_BOOKING_ID);
    expect(row.playerEmail).toBe(MOCK_PLAYER_EMAIL);
    expect(row.playerPhone).toBe(MOCK_PLAYER_PHONE);
    expect(row.id).toBe(MOCK_DEMO_BOOKING_ID);
  });

  it('persiste el enlace de correo y respeta su cooldown', () => {
    const sent = mockSendPaymentLinkEmail(MOCK_DEMO_BOOKING_ID);
    expect(sent.sentAt).toBe('2026-12-01T12:00:00.000Z');
    expect(mockGetBooking(MOCK_DEMO_BOOKING_ID)?.lastPaymentLinkEmailAt).toBe(sent.sentAt);

    expect(() => mockSendPaymentLinkEmail(MOCK_DEMO_BOOKING_ID)).toThrow(/Espera/);
    expect(mockGetBooking(MOCK_DEMO_BOOKING_ID)?.lastPaymentLinkEmailAt).toBe(sent.sentAt);

    vi.setSystemTime(new Date(sent.sentAt).getTime() + FOUR_HOURS);
    expect(mockSendPaymentLinkEmail(MOCK_DEMO_BOOKING_ID).sentAt).toBe(
      '2026-12-01T16:00:00.000Z',
    );
  });

  it('persiste el recordatorio y respeta su cooldown', () => {
    const reminder = mockSendPaymentReminder(MOCK_DEMO_BOOKING_ID, 'Paga {{codigo}}');
    expect(mockGetBooking(MOCK_DEMO_BOOKING_ID)?.lastPaymentReminderAt).toBe(reminder.sentAt);

    expect(() => mockSendPaymentReminder(MOCK_DEMO_BOOKING_ID)).toThrow(/Espera/);
    expect(mockGetBooking(MOCK_DEMO_BOOKING_ID)?.lastPaymentReminderAt).toBe(reminder.sentAt);

    vi.setSystemTime(new Date(reminder.sentAt).getTime() + FOUR_HOURS);
    expect(mockSendPaymentReminder(MOCK_DEMO_BOOKING_ID).sentAt).toBe(
      '2026-12-01T16:00:00.000Z',
    );
  });

  it('mockSetBookingStatus actualiza la reserva', () => {
    const created = mockCreateBooking({
      establishmentId: 'est-x',
      spaceId: 's1',
      playerId: MOCK_PLAYER_ID,
      paymentMethod: 'card',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const confirmed = mockSetBookingStatus(created.id, 'confirmed');
    expect(confirmed.status).toBe('confirmed');
  });

  it('mockCardPaymentStart y mockSimulateCheckout confirman según outcome', async () => {
    const created = mockCreateBooking({
      establishmentId: 'est-y',
      spaceId: 's1',
      playerId: MOCK_PLAYER_ID,
      paymentMethod: 'card',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const start = mockCardPaymentStart();
    expect(start.checkout.sessionId).toBe('mock_session');

    setMockPayOutcome('success');
    const done = mockSimulateCheckout(created.id);
    await vi.advanceTimersByTimeAsync(700);
    await done;
    expect(mockGetBookingWithPlayerContact(created.id).status).toBe('confirmed');
  });

  it('genera una reserva demo distinta por sede', () => {
    const a = ensureDemoPendingBooking('sede-a');
    const b = ensureDemoPendingBooking('sede-b');
    expect(a.id).not.toBe(b.id);
    expect(mockGetBooking(a.id)?.establishmentId).toBe('sede-a');
    expect(mockGetBooking(b.id)?.establishmentId).toBe('sede-b');
  });

  it('no vuelve a sembrar la demo después de cancelar la única reserva', () => {
    const demo: Booking = ensureDemoPendingBooking('sede-c');
    mockTenantBookings('sede-c');
    mockRemoveBooking(demo.id);
    expect(mockTenantBookings('sede-c')).toEqual([]);
  });
});
