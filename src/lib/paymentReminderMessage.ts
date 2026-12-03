export const PAYMENT_REMINDER_MESSAGE_MAX_LEN = 500;

export const DEFAULT_PAYMENT_REMINDER_TEMPLATE = `Hola, tienes pendiente el pago de tu reserva {{codigo}} en {{cancha}} ({{sede}}), {{fecha}}. Total: {{monto}}. Ingresa a la app para completar el pago.`;

export const PAYMENT_REMINDER_VARIABLES = [
  '{{codigo}}',
  '{{cancha}}',
  '{{sede}}',
  '{{fecha}}',
  '{{monto}}',
] as const;

export type PaymentReminderPlaceholders = {
  codigo: string;
  cancha: string;
  sede: string;
  fecha: string;
  monto: string;
};

export function resolvedReminderTemplate(
  saved: string | null | undefined,
): string {
  const trimmed = saved?.trim();
  return trimmed || DEFAULT_PAYMENT_REMINDER_TEMPLATE;
}

export function renderPaymentReminderMessage(
  template: string,
  values: PaymentReminderPlaceholders,
): string {
  return template
    .replaceAll('{{codigo}}', values.codigo)
    .replaceAll('{{cancha}}', values.cancha)
    .replaceAll('{{sede}}', values.sede)
    .replaceAll('{{fecha}}', values.fecha)
    .replaceAll('{{monto}}', values.monto);
}

const MOCK_TEMPLATE_KEY = 'gs_payment_reminder_template';

export function readMockPaymentReminderTemplate(establishmentId: string): string | null {
  try {
    return localStorage.getItem(`${MOCK_TEMPLATE_KEY}:${establishmentId}`);
  } catch {
    return null;
  }
}

export function writeMockPaymentReminderTemplate(
  establishmentId: string,
  template: string | null,
): void {
  try {
    const key = `${MOCK_TEMPLATE_KEY}:${establishmentId}`;
    if (!template?.trim()) localStorage.removeItem(key);
    else localStorage.setItem(key, template);
  } catch {
    // ignore
  }
}