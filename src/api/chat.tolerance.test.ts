/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  fetchAdminChatThreads,
  normalizeChatThread,
  normalizeChatThreadList,
  sendClientChatMessage,
} from './chat';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

const message = (id: string) => ({
  id,
  threadId: 't-1',
  body: 'hola',
  senderRole: 'client',
  author: { id: 'u-1' },
  createdAt: '2026-12-13T10:00:00.000Z',
  readAt: null,
});

describe('chat: hilos tolerantes a entradas parciales', () => {
  it('rechaza un hilo que no es objeto', () => {
    expect(() => normalizeChatThread(null)).toThrow(/contrato de chat inválido/);
  });

  it('acepta mensajes no publicados y conserva los campos opcionales', () => {
    const thread = normalizeChatThread({
      id: null,
      messages: [message('m-1'), { ...message('m-2'), threadId: 42 }],
      context: { bookingId: 'b-1', paymentStatus: 'pending' },
    });

    expect(thread.id).toBeNull();
    expect(thread.viewer).toBe('client');
    expect(thread.messages).toHaveLength(2);
    // Sin threadId válido el mensaje queda sin hilo, no se copia el número.
    expect(thread.messages[1].threadId).toBe('');
    expect(thread.messages[1].readAt).toBeNull();
    expect(thread.context?.paymentStatus).toBe('pending');
  });

  it('no inventa contexto sin bookingId ni mensajes utilizables', () => {
    const thread = normalizeChatThread({
      id: 't-1',
      messages: 'no',
      context: { paymentStatus: 'weird' },
    });

    expect(thread.messages).toEqual([]);
    expect(thread.context).toBeNull();
  });

  it('traduce los estados de pago conocidos del contexto', () => {
    const statuses = ['paid', 'refunded', 'not_required'] as const;

    for (const paymentStatus of statuses) {
      const thread = normalizeChatThread({
        id: 't-1',
        context: { bookingId: 'b-1', paymentStatus },
      });
      expect(thread.context?.paymentStatus).toBe(paymentStatus);
    }
  });

  it('acepta lista directa y sobre `items`, y rechaza el resto', () => {
    expect(normalizeChatThreadList([{ id: 't-1' }])).toHaveLength(1);
    expect(normalizeChatThreadList({ items: [{ id: 't-2' }] })[0].viewer).toBe('admin');
    expect(() => normalizeChatThreadList({ items: 'no' })).toThrow(
      /contrato de chat inválido/,
    );
  });
});

describe('chat: transporte tolerante', () => {
  it('rechaza un mensaje enviado sin cuerpo', async () => {
    transport = installTransport(() => ({
      status: 201,
      data: { id: 'm-1', threadId: 't-1' },
    }));

    await expect(sendClientChatMessage('est-1', 'hola')).rejects.toMatchObject({
      status: 502,
      code: 'CHAT_CONTRACT_INVALID',
    });
  });

  it('usa pendientes y 50 por defecto en la bandeja del admin', async () => {
    transport = installTransport(() => ({ status: 200, data: { items: [] } }));

    await fetchAdminChatThreads('est-1');
    await fetchAdminChatThreads('est-1', { filter: 'all', limit: 5 });

    expect(transport.requests[0].params).toEqual({ filter: 'pending', limit: 50 });
    expect(transport.requests[1].params).toEqual({ filter: 'all', limit: 5 });
  });
});
