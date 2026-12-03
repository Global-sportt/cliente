import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/venue';
import {
  MOCK_DEMO_BOOKING_ID,
  MOCK_PLAYER_EMAIL,
  MOCK_PLAYER_ID,
  MOCK_PLAYER_PHONE,
  ensureDemoPendingBooking,
  mockGetBookingWithPlayerContact,
  mockRemoveBooking,
  mockCardPaymentStart,
  mockCreateBooking,
  mockSendPaymentLinkEmail,
  mockSendPaymentReminder,
  mockSetBookingStatus,
  mockSimulateCheckout,
  mockTenantBookings,
  setMockPayOutcome,
} from './paymentFlowMock';

describe('paymentFlowMock', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockTenantBookings('est-demo');
  });

  it('mockGetBookingWithPlayerContact expone correo y teléfono demo', () => {
    const row = mockGetBookingWithPlayerContact(MOCK_DEMO_BOOKING_ID);
    expect(row.playerEmail).toBe(MOCK_PLAYER_EMAIL);
    expect(row.playerPhone).toBe(MOCK_PLAYER_PHONE);
    expect(row.id).toBe(MOCK_DEMO_BOOKING_ID);
  });

  it('mockSendPaymentLinkEmail actualiza lastPaymentLinkEmailAt', () => {
    const before = mockGetBookingWithPlayerContact(MOCK_DEMO_BOOKING_ID);
    expect(before.lastPaymentLinkEmailAt).toBeNull();
    const sent = mockSendPaymentLinkEmail(MOCK_DEMO_BOOKING_ID);
    expect(sent.sentToEmail).toBe('jugador@mock.local');
    const after = mockGetBookingWithPlayerContact(MOCK_DEMO_BOOKING_ID);
    expect(after.lastPaymentLinkEmailAt).not.toBeNull();
  });

  it('mockSendPaymentReminder y mockSetBookingStatus actualizan el store', () => {
    const created = mockCreateBooking({
      establishmentId: 'est-x',
      spaceId: 's1',
      playerId: MOCK_PLAYER_ID,
      paymentMethod: 'card',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const reminder = mockSendPaymentReminder(created.id, 'Paga {{codigo}}');
    expect(reminder.bookingId).toBe(created.id);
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
    await mockSimulateCheckout(created.id);
    expect(mockGetBookingWithPlayerContact(created.id).status).toBe('confirmed');
  });

  it('mockRemoveBooking elimina la reserva del store', () => {
    const demo: Booking = ensureDemoPendingBooking('est-other');
    expect(() => mockGetBookingWithPlayerContact(demo.id)).not.toThrow();
    mockRemoveBooking(demo.id);
    expect(() => mockGetBookingWithPlayerContact(demo.id)).toThrow(
      /Reserva mock no encontrada/,
    );
  });
});