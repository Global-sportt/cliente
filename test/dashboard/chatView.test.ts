import {
  sampleData,
  context,
  message,
  thread,
  makeClosedThread,
  makeClosedThread2,
  makeChatPaymentLabel,
  makeMessages,
  mockMessage,
  mockMessage2,
  mockFormatChatTimestamp,
} from './mocks/chatView.mock';
import { describe, expect, it } from 'vitest';

import {
  chatPaymentLabel,
  chatReadOnlyReason,
  formatChatTimestamp,
  isActiveBookingStatus,
  lastIncomingMessageId,
  messageAuthorName,
} from '../../src/dashboard/chatView';

describe('chatView', () => {
  it('considera activas solo las reservas que permiten conversar', () => {
    expect(isActiveBookingStatus(sampleData.pendingPayment)).toBe(true);
    expect(isActiveBookingStatus(sampleData.confirmed)).toBe(true);
    expect(isActiveBookingStatus(sampleData.checkedIn)).toBe(true);
    expect(isActiveBookingStatus(sampleData.completed)).toBe(false);
    expect(isActiveBookingStatus(sampleData.cancelled)).toBe(false);
  });

  it('explica el solo lectura por el estado terminal de la reserva', () => {
    expect(chatReadOnlyReason(thread())).toBeNull();

    const reason = chatReadOnlyReason(
      thread(makeClosedThread()),
    );

    expect(reason).toContain('BK-1');
    expect(reason).toContain('Cancelada');
    expect(reason).toContain('no admite mensajes nuevos');
  });

  it('usa un motivo genérico cuando la sede cierra el hilo', () => {
    const reason = chatReadOnlyReason(
      thread(makeClosedThread2()),
    );

    expect(reason).toContain('conversación está cerrada');
  });

  it('compone método y estado de pago sin inventar datos', () => {
    expect(chatPaymentLabel(context)).toBe('Tarjeta · Pagado');
    expect(chatPaymentLabel(makeChatPaymentLabel())).toBe(
      'Tarjeta',
    );
  });

  it('encuentra el último mensaje entrante según el lado del lector', () => {
    const messages = makeMessages();

    expect(lastIncomingMessageId({ messages }, sampleData.client)).toBe('m-2');
    expect(lastIncomingMessageId({ messages }, sampleData.admin)).toBe('m-3');
    expect(lastIncomingMessageId({ messages: [] }, sampleData.admin)).toBeNull();
  });

  it('etiqueta autores sin nombre y formatea la hora en la zona de la sede', () => {
    expect(messageAuthorName(message(mockMessage, sampleData.admin))).toBe('Administrador');
    expect(messageAuthorName(message(mockMessage2, sampleData.client))).toBe('Cliente');
    expect(
      formatChatTimestamp(mockFormatChatTimestamp, sampleData.americaBogota),
    ).toMatch(/1:00/);
  });
});
