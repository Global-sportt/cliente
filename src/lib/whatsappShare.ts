/** Dígitos E.164 sin + (p. ej. 573001234567 para Colombia). */
export function normalizeWhatsAppPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10 && digits.startsWith('3')) {
    return `57${digits}`;
  }
  return digits;
}

export function buildPaymentLinkWhatsAppUrl(paymentUrl: string, publicCode?: string): string {
  const code = publicCode?.trim() ? ` (${publicCode})` : '';
  const text = `Hola, completa el pago de tu reserva${code} en este enlace: ${paymentUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildPaymentLinkWhatsAppUrlForPhone(
  phone: string,
  paymentUrl: string,
  publicCode?: string,
): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) return null;
  const code = publicCode?.trim() ? ` (${publicCode})` : '';
  const text = `Hola, completa el pago de tu reserva${code} en este enlace: ${paymentUrl}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}