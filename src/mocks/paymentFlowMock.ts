import type { PaymentLinkEmailResponse } from '../api/bookingPaymentLinkEmail';
import type { PaymentReminderResponse } from '../api/bookingPaymentReminder';
import { PAYMENT_LINK_EMAIL_COOLDOWN_MS } from '../lib/paymentLinkEmailCooldown';
import type { CardPaymentStartResponse } from '../api/cardPayments';
import type { Booking, BookingStatus, PaymentMethod } from '../api/venue';
import { PREVIEW_ESTABLISHMENT_ID, PREVIEW_COURT_ID } from '../auth/routePreview';
import { PAYMENT_REMINDER_COOLDOWN_MS } from '../lib/paymentReminderCooldown';
import {
  readMockPaymentReminderTemplate,
  renderPaymentReminderMessage,
  resolvedReminderTemplate,
} from '../lib/paymentReminderMessage';

export type MockPayOutcome = 'success' | 'pending';

/** En `npm run dev` activo por defecto. Desactivar con `VITE_PAYMENT_FLOW_MOCK=0`. */
export const paymentFlowMockEnabled = (): boolean => {
  if (!import.meta.env.DEV) return false;
  const flag = import.meta.env.VITE_PAYMENT_FLOW_MOCK;
  return flag !== '0' && flag !== 'false' && flag !== 'off';
};

export const MOCK_PLAYER_ID = '00000000-0000-4000-8000-000000000020';
export const MOCK_PLAYER_DOCUMENT = '1000123456';
export const MOCK_PLAYER_PHONE = '+57 300 123 4567';
export const MOCK_PLAYER_EMAIL = 'jugador.demo@example.test';
/** La cancha demo es la de la vista previa: no se declara un UUID propio. */
export const MOCK_COURT_ID = PREVIEW_COURT_ID;
/** Reserva demo fija para `/pagar/reserva/:id` en desarrollo (sin sesión). */
export const MOCK_DEMO_BOOKING_ID = '00000000-0000-4000-8000-000000000088';
/** Código público de la reserva sembrada y llave de transferencia simulada. */
export const MOCK_DEMO_PUBLIC_CODE = 'MOCK-DEMO';
export const MOCK_TRANSFER_KEY = 'DEMO-LLAVE-0001';
export { PREVIEW_ESTABLISHMENT_ID as MOCK_ESTABLISHMENT_ID };

const store = new Map<string, Booking>();
const seededEstablishments = new Set<string>();
let payOutcome: MockPayOutcome = 'success';
let codeSeq = 1;

/** Id estable por sede: el fijo solo se reserva para la vista previa pública. */
const demoBookingId = (establishmentId: string): string =>
  establishmentId === PREVIEW_ESTABLISHMENT_ID
    ? MOCK_DEMO_BOOKING_ID
    : `mock-demo-${establishmentId}`;

/** Vacía el estado del mock; solo para aislar pruebas. */
export const resetPaymentFlowMock = (): void => {
  store.clear();
  seededEstablishments.clear();
  payOutcome = 'success';
  codeSeq = 1;
};

const iso = (hoursFromNow: number) =>
  new Date(Date.now() + hoursFromNow * 3_600_000).toISOString();

export const setMockPayOutcome = (outcome: MockPayOutcome): void => {
  payOutcome = outcome;
};

export const getMockPayOutcome = (): MockPayOutcome => payOutcome;

export const mockCreateBooking = (input: {
  establishmentId: string;
  spaceId: string;
  playerId: string;
  paymentMethod: PaymentMethod;
  startsAt: string;
  endsAt: string;
}): Booking => {
  const status: BookingStatus =
    input.paymentMethod === 'card' ? 'pending_payment' : 'confirmed';
  const booking: Booking = {
    id: crypto.randomUUID(),
    publicCode: `MOCK-${String(codeSeq++).padStart(4, '0')}`,
    establishmentId: input.establishmentId,
    spaceId: input.spaceId,
    playerId: input.playerId,
    createdByUserId: MOCK_PLAYER_ID,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    status,
    paymentMethod: input.paymentMethod,
    totalMinor: '4500000',
    currency: 'COP',
    expiresAt: iso(2),
    lastPaymentReminderAt: null,
    lastPaymentLinkEmailAt: null,
    createdAt: iso(-0.1),
    updatedAt: iso(-0.1),
  };
  store.set(booking.id, booking);
  return booking;
};

export const mockGetBooking = (bookingId: string): Booking | undefined => store.get(bookingId);

export const mockGetBookingWithPlayerContact = (bookingId: string) => {
  const booking = store.get(bookingId);
  if (!booking) throw new Error('Reserva mock no encontrada.');
  return {
    ...booking,
    playerEmail: MOCK_PLAYER_EMAIL,
    playerPhone: MOCK_PLAYER_PHONE,
  };
};

export const mockSendPaymentLinkEmail = (bookingId: string): PaymentLinkEmailResponse => {
  const booking = store.get(bookingId);
  if (!booking) throw new Error('Reserva mock no encontrada.');
  const now = Date.now();
  if (booking.lastPaymentLinkEmailAt) {
    const next =
      new Date(booking.lastPaymentLinkEmailAt).getTime() + PAYMENT_LINK_EMAIL_COOLDOWN_MS;
    if (next > now) {
      throw new Error('Ya enviaste el enlace por correo hace poco. Espera antes de reenviar.');
    }
  }
  const sentAt = new Date(now).toISOString();
  if (import.meta.env.DEV) {
    console.info('[mock] payment link email to player');
  }
  const updated: Booking = {
    ...booking,
    lastPaymentLinkEmailAt: sentAt,
    updatedAt: sentAt,
  };
  store.set(bookingId, updated);
  return {
    bookingId,
    publicCode: booking.publicCode,
    sentAt,
    nextAllowedAt: new Date(now + PAYMENT_LINK_EMAIL_COOLDOWN_MS).toISOString(),
    sentToEmail: 'jugador@mock.local',
  };
};

export const mockSendPaymentReminder = (
  bookingId: string,
  messageTemplate?: string,
): PaymentReminderResponse => {
  const booking = store.get(bookingId);
  if (!booking) throw new Error('Reserva mock no encontrada.');
  const now = Date.now();
  if (booking.lastPaymentReminderAt) {
    const next =
      new Date(booking.lastPaymentReminderAt).getTime() + PAYMENT_REMINDER_COOLDOWN_MS;
    if (next > now) {
      throw new Error('Ya enviaste un recordatorio hace poco. Espera antes de reenviar.');
    }
  }
  const sentAt = new Date(now).toISOString();
  const template = resolvedReminderTemplate(
    messageTemplate?.trim() || readMockPaymentReminderTemplate(booking.establishmentId),
  );
  const pushBody = renderPaymentReminderMessage(template, {
    codigo: booking.publicCode,
    cancha: 'Cancha demo',
    sede: 'Sede demo',
    fecha: new Date(booking.startsAt).toLocaleString('es-CO'),
    monto: '$45.000',
  });
  if (import.meta.env.DEV) {
    console.info('[mock] payment reminder push:', pushBody);
  }
  const updated: Booking = {
    ...booking,
    lastPaymentReminderAt: sentAt,
    updatedAt: sentAt,
  };
  store.set(bookingId, updated);
  return {
    bookingId,
    publicCode: booking.publicCode,
    sentAt,
    nextAllowedAt: new Date(now + PAYMENT_REMINDER_COOLDOWN_MS).toISOString(),
  };
};

export const mockSetBookingStatus = (bookingId: string, status: BookingStatus): Booking => {
  const current = store.get(bookingId);
  if (!current) {
    throw new Error('Reserva mock no encontrada.');
  }
  if (status === 'cancelled') {
    return mockRemoveBooking(bookingId);
  }
  const updated = { ...current, status, updatedAt: new Date().toISOString() };
  store.set(bookingId, updated);
  return updated;
};

/** Cancelar en demo = quitar del store (libera el slot en UI). */
export const mockRemoveBooking = (bookingId: string): Booking => {
  const current = store.get(bookingId);
  if (!current) {
    throw new Error('Reserva mock no encontrada.');
  }
  store.delete(bookingId);
  return { ...current, status: 'cancelled', updatedAt: new Date().toISOString() };
};

export const mockCardPaymentStart = (): CardPaymentStartResponse => ({
  paymentId: crypto.randomUUID(),
  reference: `MOCK-REF-${codeSeq}`,
  status: 'pending',
  currency: 'COP',
  bookingAmountMinor: '4500000',
  platformFeeMinor: '225000',
  gatewayFeeEstimatedMinor: '180000',
  totalMinor: '4905000',
  internationalCardsAllowed: true,
  checkout: {
    sessionId: 'mock_session',
    checkoutScriptUrl: 'https://checkout.epayco.co/checkout-v2.js',
    testMode: true,
  },
});

export const mockSimulateCheckout = async (bookingId: string): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 700));
  if (payOutcome === 'success') {
    mockSetBookingStatus(bookingId, 'confirmed');
  }
};

export const mockSlot = () => ({
  startsAt: iso(24),
  endsAt: iso(25.5),
  priceMinor: '4500000',
  currency: 'COP',
  available: true,
});

/** Listado de reservas mock para una sede. Solo siembra la demo en la primera carga. */
export const mockTenantBookings = (establishmentId: string): Booking[] => {
  const list = [...store.values()].filter((item) => item.establishmentId === establishmentId);
  if (!seededEstablishments.has(establishmentId)) {
    seededEstablishments.add(establishmentId);
    if (list.length === 0) {
      list.push(ensureDemoPendingBooking(establishmentId));
    }
  }
  return list.sort((left, right) => left.startsAt.localeCompare(right.startsAt));
};

/** Reserva pendiente de pago reutilizable para pruebas en panel. */
export const ensureDemoPendingBooking = (establishmentId: string): Booking => {
  const pending = [...store.values()].find(
    (item) =>
      item.establishmentId === establishmentId &&
      item.paymentMethod === 'card' &&
      item.status === 'pending_payment',
  );
  if (pending) return pending;

  const slot = mockSlot();
  const booking: Booking = {
    id: demoBookingId(establishmentId),
    publicCode: MOCK_DEMO_PUBLIC_CODE,
    establishmentId,
    spaceId: MOCK_COURT_ID,
    playerId: MOCK_PLAYER_ID,
    createdByUserId: MOCK_PLAYER_ID,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '4500000',
    currency: 'COP',
    expiresAt: iso(2),
    lastPaymentReminderAt: null,
    lastPaymentLinkEmailAt: null,
    createdAt: iso(-0.1),
    updatedAt: iso(-0.1),
  };
  store.set(booking.id, booking);
  return booking;
};

/** Asegura la reserva demo en el store (p. ej. vista pública sin abrir el panel). */
export const seedDemoBookingForPublicPay = (establishmentId: string): Booking =>
  ensureDemoPendingBooking(establishmentId);