import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../api/venue';
import {
  MOCK_DEMO_BOOKING_ID,
  MOCK_PLAYER_EMAIL,
  MOCK_PLAYER_PHONE,
  ensureDemoPendingBooking,
  mockGetBookingWithPlayerContact,
  mockRemoveBooking,
  mockSendPaymentLinkEmail,
  mockTenantBookings,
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

  it('mockRemoveBooking elimina la reserva del store', () => {
    const demo: Booking = ensureDemoPendingBooking('est-other');
    expect(() => mockGetBookingWithPlayerContact(demo.id)).not.toThrow();
    mockRemoveBooking(demo.id);
    expect(() => mockGetBookingWithPlayerContact(demo.id)).toThrow(
      /Reserva mock no encontrada/,
    );
  });
});