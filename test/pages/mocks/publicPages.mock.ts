import type { Booking } from '../../../src/api/venue';

export const bookingId = '00000000-0000-4000-8000-000000000001';

export const booking: Booking = {
  id: bookingId,
  publicCode: 'R-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment',
  paymentMethod: 'card',
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

export const makeConfirmedResolveBookingForPaymentResponse = () => ({ ...booking, status: 'confirmed' as const });

export const makeExpiredResolveBookingForPaymentResponse = () => ({ ...booking, status: 'expired' as const });

export const makeConfirmedResolveBookingForPaymentResponse2 = () => ({
  ...booking,
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
});

export const makeInternalError = () => ({
  status: 500,
  code: 'INTERNAL' as const,
  message: 'Internal Server Error',
});

export const makePendingPaymentFetchBookingTransferInstructionsResponse = () => ({
  bookingId,
  publicCode: 'R-1',
  paymentMethod: 'transfer' as const,
  status: 'pending_payment' as const,
  totalMinor: '4500000',
  currency: 'COP' as const,
  expiresAt: null,
  transferKey: 'llave-demo-1234',
});

export const makeEstablishmentResponse = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
});

export const makeResolvePublicBookingForPaymentResponse = () => ({
  ...booking,
  paymentMethod: 'transfer' as const,
});

export const makeConfirmedResolvePublicBookingForPaymentResponse = () => ({
  ...booking,
  paymentMethod: 'transfer' as const,
  status: 'confirmed' as const,
});

export const sampleData = {
  authCallbackRoute: '/auth/callback?oauth=error&reason=access_denied',
  authCallbackRoute2: '/auth/callback?oauth=error&reason=raro',
  authCallbackRoute3: '/auth/callback',
  authCallbackRoute4: '/auth/callback?oauth=error&reason=access_denied&from=%2Fcuenta',
  authCallbackRoute5: '/auth/callback?oauth=success&from=%2Fcuenta',
  authCallbackRoute6: '/auth/callback?oauth=success&from=%2Fpanel%2Fest-1%2Fespacios',
  reservasNoEsUuidRoute: '/reservas/no-es-uuid',
  pagarReservaPublicaNopeRoute: '/pagar/reserva-publica/nope',
} as const;
