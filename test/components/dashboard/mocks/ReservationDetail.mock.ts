import { type ComponentProps } from 'react';
import type { BookingView } from '../../../../src/dashboard/bookingView';
import { ReservationDetail } from '../../../../src/components/dashboard/ReservationDetail';

export const reservation: BookingView = {
  id: 'res-1',
  publicCode: 'BK-RES',
  court: 'Cancha central',
  when: 'Mañana',
  schedule: '08:00 – 09:00',
  priceLabel: '$45.000',
  client: 'Cliente demo',
  administrator: null,
  status: 'pending_payment',
  statusLabel: 'Pendiente de pago',
  sport: 'futbol',
};

export const paymentProps: ComponentProps<typeof ReservationDetail> = {
  reservation,
  onClose: () => undefined,
  paymentMethod: 'card',
  establishmentId: 'est-1',
  booking: { id: 'res-1', playerId: 'p1' },
};

export const makeHttp200Id = () => ({
  status: 200,
  data: { id: 'res-1', playerPhone: '3009998877', playerEmail: 'j@test.com' },
});

export const makeConfirmedRenderDetail = () => ({
  ...paymentProps,
  reservation: { ...reservation, status: 'confirmed' as const, statusLabel: 'Confirmada' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeHttp200Id2 = () => ({
  status: 200,
  data: { id: 'res-1', playerPhone: '3001112233', playerEmail: 'j@test.com' },
});

export const makeConfirmedReservation = () => ({ ...reservation, id: 'bk-9', status: 'confirmed' as const, statusLabel: 'Confirmada' });

export const makeCreditAction = () => ({ disabled: true });

export const makeHttp200Response = () => ({ status: 200, data: {} });

export const makeUnauthenticatedError = () => ({
  status: 401,
  data: { status: 401, code: 'UNAUTHENTICATED' as const, message: 'no' },
});

export const sampleData = {
  paymentMethod: 'transfer',
} as const;
