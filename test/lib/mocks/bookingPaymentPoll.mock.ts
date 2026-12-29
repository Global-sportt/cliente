import type { Booking } from '../../../src/api/bookings';

export function booking(status: Booking['status']): Booking {
  return {
    id: 'b1',
    publicCode: 'BK',
    establishmentId: 'e1',
    spaceId: 's1',
    playerId: 'p1',
    createdByUserId: 'p1',
    startsAt: '',
    endsAt: '',
    status,
    paymentMethod: 'card',
    totalMinor: '1',
    currency: 'COP',
    expiresAt: null,
    createdAt: '',
    updatedAt: '',
  };
}

export const mockBooking = 'confirmed';

export const mockBooking2 = 'pending_payment';

export const makeIsCardPaymentSettled = () => ({ ...booking('confirmed'), paymentMethod: 'cash' as const });

export const makeWaitForBookingConfirmation = () => ({ timeoutMs: 5_000 });

export const makeMockResolvedValueOnceResponse = () => ({ ...booking('pending_payment'), publicCode: 'segunda' });
