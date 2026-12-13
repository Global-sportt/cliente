import type { BookingStatus } from '../api/bookings';
import type {
  ChatBookingContext,
  ChatMessage,
  ChatPaymentStatus,
  ChatThread,
  ChatThreadSummary,
  ChatViewer,
} from '../api/chat';
import { PAYMENT_METHOD_LABEL, STATUS_LABEL } from './bookingView';

/** Estados con los que el cliente todavía puede hablar con la sede. */
export const ACTIVE_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'pending_payment',
  'confirmed',
  'checked_in',
]);

export function isActiveBookingStatus(status: BookingStatus): boolean {
  return ACTIVE_BOOKING_STATUSES.has(status);
}

export const CHAT_PAYMENT_STATUS_LABEL: Record<ChatPaymentStatus, string> = {
  pending: 'Pendiente',
  paid: 'Pagado',
  refunded: 'Reembolsado',
  not_required: 'No requiere pago',
};

/** `Efectivo · Pendiente`; sin estado de pago queda solo el método. */
export function chatPaymentLabel(context: ChatBookingContext): string {
  const method = PAYMENT_METHOD_LABEL[context.paymentMethod] ?? context.paymentMethod;
  if (!context.paymentStatus) return method;
  return `${method} · ${CHAT_PAYMENT_STATUS_LABEL[context.paymentStatus]}`;
}

/**
 * Motivo visible del solo lectura. La API manda `readOnly`; el portal lo
 * recalcula con el contexto para poder explicar la causa sin otra llamada.
 */
export function chatReadOnlyReason(
  thread: Pick<ChatThread, 'readOnly' | 'status'> & {
    context?: ChatThreadSummary['context'];
  },
): string | null {
  if (!thread.readOnly && thread.status !== 'closed') return null;

  const context = thread.context;
  if (context && !isActiveBookingStatus(context.status)) {
    return `La reserva ${context.publicCode || ''} está ${
      STATUS_LABEL[context.status] ?? context.status
    }: el historial queda visible, pero no admite mensajes nuevos.`.replace(
      /\s+/g,
      ' ',
    );
  }

  return 'La conversación está cerrada: el historial queda visible, pero no admite mensajes nuevos.';
}

/** Último mensaje del otro lado, el que se marca leído al abrir el hilo. */
export function lastIncomingMessageId(
  thread: Pick<ChatThread, 'messages'>,
  viewer: ChatViewer,
): string | null {
  const incoming: ChatMessage['senderRole'] =
    viewer === 'client' ? 'admin' : 'client';
  for (let index = thread.messages.length - 1; index >= 0; index -= 1) {
    if (thread.messages[index].senderRole === incoming) {
      return thread.messages[index].id;
    }
  }
  return null;
}

export function messageAuthorName(message: ChatMessage): string {
  return (
    message.author.displayName?.trim() ||
    (message.senderRole === 'admin' ? 'Administrador' : 'Cliente')
  );
}

export function formatChatTimestamp(
  instant: string,
  timeZone: string,
  withDate = false,
): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('es-CO', {
    day: withDate ? 'numeric' : undefined,
    month: withDate ? 'short' : undefined,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(date);
}
