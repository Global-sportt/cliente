import { request } from './client';

export type CardPaymentStatus = 'pending' | 'approved' | 'declined' | 'failed' | 'paid_unmatched';

export type CardOrigin = 'national' | 'international';

/** Respuesta de `POST …/card-payment` (jugador o tenant). */
export interface CardPaymentStartResponse {
  paymentId: string;
  reference: string;
  status: CardPaymentStatus;
  currency: string;
  bookingAmountMinor: string;
  platformFeeMinor: string;
  gatewayFeeEstimatedMinor: string;
  totalMinor: string;
  internationalCardsAllowed: boolean;
  checkout: {
    sessionId: string;
    checkoutScriptUrl: string;
    testMode: boolean;
  };
}

export function startTenantCardPayment(
  establishmentId: string,
  bookingId: string,
  options: { cardOrigin?: CardOrigin } = {},
): Promise<CardPaymentStartResponse> {
  return request<CardPaymentStartResponse>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/card-payment`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.cardOrigin ? { cardOrigin: options.cardOrigin } : {}),
    },
  );
}

export function startMyCardPayment(
  bookingId: string,
  options: { cardOrigin?: CardOrigin } = {},
): Promise<CardPaymentStartResponse> {
  return request<CardPaymentStartResponse>(
    `/me/bookings/${encodeURIComponent(bookingId)}/card-payment`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.cardOrigin ? { cardOrigin: options.cardOrigin } : {}),
    },
  );
}