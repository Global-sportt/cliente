/** @vitest-environment jsdom */
import {
  sampleData,
  makeChatThreadInput,
  makeChatThreadInput2,
  mockTId,
  mockBookingId,
  makeChatThreadListInput,
  makeChatThreadListInput2,
  makeChatThreadListInput3,
  makeHttp201Id,
  mockSendClientChatMessage,
  makeHttp200Items,
  makeAdminChatThreadsInput,
} from './mocks/chat.tolerance.mock';
import { afterEach, describe, expect, it } from 'vitest';
import {
  fetchAdminChatThreads,
  normalizeChatThread,
  normalizeChatThreadList,
  sendClientChatMessage,
} from '../../src/api/chat';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('chat: hilos tolerantes a entradas parciales', () => {
  it('rechaza un hilo que no es objeto', () => {
    expect(() => normalizeChatThread(null)).toThrow(/contrato de chat inválido/);
  });

  it('acepta mensajes no publicados y conserva los campos opcionales', () => {
    const thread = normalizeChatThread(makeChatThreadInput());

    expect(thread.id).toBeNull();
    expect(thread.viewer).toBe('client');
    expect(thread.messages).toHaveLength(2);
    // Sin threadId válido el mensaje queda sin hilo, no se copia el número.
    expect(thread.messages[1].threadId).toBe('');
    expect(thread.messages[1].readAt).toBeNull();
    expect(thread.context?.paymentStatus).toBe('pending');
  });

  it('no inventa contexto sin bookingId ni mensajes utilizables', () => {
    const thread = normalizeChatThread(makeChatThreadInput2());

    expect(thread.messages).toEqual([]);
    expect(thread.context).toBeNull();
  });

  it('traduce los estados de pago conocidos del contexto', () => {
    const statuses = ['paid', 'refunded', 'not_required'] as const;

    for (const paymentStatus of statuses) {
      const thread = normalizeChatThread({
        id: mockTId,
        context: { bookingId: mockBookingId, paymentStatus },
      });
      expect(thread.context?.paymentStatus).toBe(paymentStatus);
    }
  });

  it('acepta lista directa y sobre `items`, y rechaza el resto', () => {
    expect(normalizeChatThreadList(makeChatThreadListInput())).toHaveLength(1);
    expect(normalizeChatThreadList(makeChatThreadListInput2())[0].viewer).toBe('admin');
    expect(() => normalizeChatThreadList(makeChatThreadListInput3())).toThrow(
      /contrato de chat inválido/,
    );
  });
});

describe('chat: transporte tolerante', () => {
  it('rechaza un mensaje enviado sin cuerpo', async () => {
    transport = installTransport(() => (makeHttp201Id()));

    await expect(sendClientChatMessage(mockSendClientChatMessage, sampleData.hola)).rejects.toMatchObject({
      status: 502,
      code: 'CHAT_CONTRACT_INVALID',
    });
  });

  it('usa pendientes y 50 por defecto en la bandeja del admin', async () => {
    transport = installTransport(() => (makeHttp200Items()));

    await fetchAdminChatThreads(mockSendClientChatMessage);
    await fetchAdminChatThreads(mockSendClientChatMessage, makeAdminChatThreadsInput());

    expect(transport.requests[0].params).toEqual({ filter: 'pending', limit: 50 });
    expect(transport.requests[1].params).toEqual({ filter: 'all', limit: 5 });
  });
});
