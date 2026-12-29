import type { BookingView } from '../../../../src/dashboard/bookingView';

export const reservation: BookingView = {
  id: 'bk-1',
  publicCode: 'R-1',
  court: 'Cancha Norte',
  when: '5 dic, 10:00',
  schedule: 'Viernes, 5 de diciembre, 10:00',
  priceLabel: '$ 45.000',
  client: 'Ana Pérez',
  administrator: null,
  status: 'pending_payment',
  statusLabel: 'Pendiente de pago',
  sport: 'padel',
};

export const mockEstablishmentName = "Sede Norte";

export const makeModalInput = () => ({ messageTemplate: '   ' });

export const makePlantillaInput = () => ({
  target: { value: 'Nuevo mensaje' },
});

export const makeModalInput2 = () => ({ pending: true });
