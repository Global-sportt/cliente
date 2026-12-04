import { request } from './client';

export type PaymentReminderResponse = {
  bookingId: string;
  publicCode: string;
  sentAt: string;
  nextAllowedAt: string;
};

export function sendBookingPaymentReminder(
  establishmentId: string,
  bookingId: string,
  options: { message?: string } = {},
): Promise<PaymentReminderResponse> {
  return request<PaymentReminderResponse>(
    `/establishments/${encodeURIComponent(establishmentId)}/bookings/${encodeURIComponent(bookingId)}/payment-reminder`,
    {
      method: 'POST',
      data: options.message?.trim() ? { message: options.message.trim() } : {},
    },
  );
}