import { describe, expect, it } from 'vitest';
import type { ChatMessage, ChatThread } from '../api/chat';
import {
  chatPaymentLabel,
  chatReadOnlyReason,
  formatChatTimestamp,
  isActiveBookingStatus,
  lastIncomingMessageId,
  messageAuthorName,
} from './chatView';

const context = {
  bookingId: 'b-1',
  publicCode: 'BK-1',
  space: { id: 's-1', name: 'Cancha 1' },
  startsAt: '2026-12-20T14:00:00.000Z',
  endsAt: '2026-12-20T15:00:00.000Z',
  status: 'confirmed' as const,
  paymentMethod: 'card' as const,
  paymentStatus: 'paid' as const,
  totalMinor: '25000',
  currency: 'COP',
};

function message(
  id: string,
  senderRole: 'client' | 'admin',
  body = id,
): ChatMessage {
  return {
    id,
    threadId: 't-1',
    body,
    senderRole,
    author: { id: 'u-1', displayName: null, avatarUrl: null },
    createdAt: '2026-12-13T18:00:00.000Z',
    readAt: null,
  };
}

function thread(overrides: Partial<ChatThread> = {}): ChatThread {
  return {
    id: 't-1',
    viewer: 'client',
    establishment: { id: 'e-1', name: 'Sede', timezone: 'America/Bogota' },
    client: { id: 'c-1', displayName: 'Ana', avatarUrl: null },
    status: 'open',
    readOnly: false,
    unreadCount: 0,
    lastMessage: null,
    context,
    createdAt: null,
    updatedAt: null,
    messages: [],
    ...overrides,
  };
}

describe('chatView', () => {
  it('considera activas solo las reservas que permiten conversar', () => {
    expect(isActiveBookingStatus('pending_payment')).toBe(true);
    expect(isActiveBookingStatus('confirmed')).toBe(true);
    expect(isActiveBookingStatus('checked_in')).toBe(true);
    expect(isActiveBookingStatus('completed')).toBe(false);
    expect(isActiveBookingStatus('cancelled')).toBe(false);
  });

  it('explica el solo lectura por el estado terminal de la reserva', () => {
    expect(chatReadOnlyReason(thread())).toBeNull();

    const reason = chatReadOnlyReason(
      thread({
        readOnly: true,
        status: 'closed',
        context: { ...context, status: 'cancelled' },
      }),
    );

    expect(reason).toContain('BK-1');
    expect(reason).toContain('Cancelada');
    expect(reason).toContain('no admite mensajes nuevos');
  });

  it('usa un motivo genérico cuando la sede cierra el hilo', () => {
    const reason = chatReadOnlyReason(
      thread({ readOnly: true, status: 'closed', context: null }),
    );

    expect(reason).toContain('conversación está cerrada');
  });

  it('compone método y estado de pago sin inventar datos', () => {
    expect(chatPaymentLabel(context)).toBe('Tarjeta · Pagado');
    expect(chatPaymentLabel({ ...context, paymentStatus: null })).toBe(
      'Tarjeta',
    );
  });

  it('encuentra el último mensaje entrante según el lado del lector', () => {
    const messages = [
      message('m-1', 'client'),
      message('m-2', 'admin'),
      message('m-3', 'client'),
    ];

    expect(lastIncomingMessageId({ messages }, 'client')).toBe('m-2');
    expect(lastIncomingMessageId({ messages }, 'admin')).toBe('m-3');
    expect(lastIncomingMessageId({ messages: [] }, 'admin')).toBeNull();
  });

  it('etiqueta autores sin nombre y formatea la hora en la zona de la sede', () => {
    expect(messageAuthorName(message('m-1', 'admin'))).toBe('Administrador');
    expect(messageAuthorName(message('m-2', 'client'))).toBe('Cliente');
    expect(
      formatChatTimestamp('2026-12-13T18:00:00.000Z', 'America/Bogota'),
    ).toMatch(/1:00/);
  });
});
