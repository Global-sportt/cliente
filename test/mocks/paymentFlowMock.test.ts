import {
  sampleData,
  FOUR_HOURS,
  mockDate,
  mockEstablishmentId,
  mockSpaceId,
  mockEstablishmentId2,
} from './mocks/paymentFlowMock.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../../src/api/venue';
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
} from '../../src/mocks/paymentFlowMock';

describe('paymentFlowMock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockDate));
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
    const reminder = mockSendPaymentReminder(MOCK_DEMO_BOOKING_ID, sampleData.pagaCodigo);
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
      establishmentId: mockEstablishmentId,
      spaceId: mockSpaceId,
      playerId: MOCK_PLAYER_ID,
      paymentMethod: sampleData.paymentMethod,
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const confirmed = mockSetBookingStatus(created.id, sampleData.confirmed);
    expect(confirmed.status).toBe('confirmed');
  });

  it('mockCardPaymentStart y mockSimulateCheckout confirman según outcome', async () => {
    const created = mockCreateBooking({
      establishmentId: mockEstablishmentId2,
      spaceId: mockSpaceId,
      playerId: MOCK_PLAYER_ID,
      paymentMethod: sampleData.paymentMethod,
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const start = mockCardPaymentStart();
    expect(start.checkout.sessionId).toBe('mock_session');

    setMockPayOutcome(sampleData.success);
    const done = mockSimulateCheckout(created.id);
    await vi.advanceTimersByTimeAsync(700);
    await done;
    expect(mockGetBookingWithPlayerContact(created.id).status).toBe('confirmed');
  });

  it('genera una reserva demo distinta por sede', () => {
    const a = ensureDemoPendingBooking(sampleData.sedeA);
    const b = ensureDemoPendingBooking(sampleData.sedeB);
    expect(a.id).not.toBe(b.id);
    expect(mockGetBooking(a.id)?.establishmentId).toBe('sede-a');
    expect(mockGetBooking(b.id)?.establishmentId).toBe('sede-b');
  });

  it('no vuelve a sembrar la demo después de cancelar la única reserva', () => {
    const demo: Booking = ensureDemoPendingBooking(sampleData.sedeC);
    mockTenantBookings(sampleData.sedeC);
    mockRemoveBooking(demo.id);
    expect(mockTenantBookings(sampleData.sedeC)).toEqual([]);
  });
});
