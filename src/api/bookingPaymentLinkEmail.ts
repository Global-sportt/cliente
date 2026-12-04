import { request } from './client';

export type PaymentLinkEmailResponse = {
  bookingId: string;
  publicCode: string;
  sentAt: string;
  nextAllowedAt: string;
  sentToEmail: string;
};

export function sendBookingPaymentLinkEmail(
  establishmentId: string,
  bookingId: string,
): Promise<PaymentLinkEmailResponse> {
  return request<PaymentLinkEmailResponse>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/payment-link-email`,
    { method: 'POST', data: {} },
  );
}