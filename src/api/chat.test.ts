/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, login, logout } from './client';
import {
  fetchAdminChatThread,
  fetchAdminChatThreads,
  fetchClientChatThread,
  markAdminChatRead,
  markClientChatRead,
  normalizeChatThread,
  sendAdminChatMessage,
  sendClientChatMessage,
} from './chat';
import { installTransport } from './testTransport';
import { PREVIEW_USER } from '../auth/routePreview';

const message = {
  id: 'm-1',
  threadId: 't-1',
  body: 'Hola',
  senderRole: 'admin',
  author: { id: 'u-1', displayName: 'Admin', avatarUrl: null },
  createdAt: '2026-12-13T18:00:00.000Z',
  readAt: null,
};

const thread = {
  id: 't-1',
  viewer: 'client',
  establishment: { id: 'e-1', name: 'Sede Norte', timezone: 'America/Bogota' },
  client: { id: 'c-1', displayName: 'Ana', avatarUrl: null },
  status: 'open',
  readOnly: false,
  unreadCount: 1,
  lastMessage: {
    id: 'm-1',
    body: 'Hola',
    senderRole: 'admin',
    createdAt: '2026-12-13T18:00:00.000Z',
  },
  context: {
    bookingId: 'b-1',
    publicCode: 'BK-1',
    space: { id: 's-1', name: 'Cancha 1' },
    startsAt: '2026-12-20T14:00:00.000Z',
    endsAt: '2026-12-20T15:00:00.000Z',
    status: 'confirmed',
    paymentMethod: 'cash',
    paymentStatus: 'pending',
    totalMinor: '25000',
    currency: 'COP',
  },
  createdAt: '2026-12-13T17:00:00.000Z',
  updatedAt: '2026-12-13T18:00:00.000Z',
  messages: [message],
};

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  document.cookie = 'reservas_csrf=csrf-1';
  transport = installTransport(() => ({ status: 200, data: thread }));
});

afterEach(() => {
  transport.restore();
});

describe('chat API', () => {
  it('lee el hilo general del cliente y normaliza el contrato', async () => {
    const result = await fetchClientChatThread('e-1');

    expect(transport.requests[0].url).toBe('/establishments/e-1/chat/thread');
    expect(result.viewer).toBe('client');
    expect(result.readOnly).toBe(false);
    expect(result.context?.space.name).toBe('Cancha 1');
    expect(result.messages[0].senderRole).toBe('admin');
  });

  it('envía el mensaje del cliente con el cuerpo recortado por la API', async () => {
    transport.setHandler(() => ({ status: 201, data: { ...message, senderRole: 'client' } }));
    const result = await sendClientChatMessage('e-1', 'Hola');

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/e-1/chat/thread/messages');
    expect(request.method).toBe('post');
    expect(JSON.parse(String(request.data))).toEqual({ body: 'Hola' });
    expect(result.senderRole).toBe('client');
  });

  it('marca leído hasta el último mensaje indicado', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { threadId: 't-1', readAt: '2026-12-13T18:05:00.000Z', unreadCount: 0 },
    }));

    const result = await markClientChatRead('e-1', 'm-1');

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/e-1/chat/thread/read');
    expect(JSON.parse(String(request.data))).toEqual({ lastMessageId: 'm-1' });
    expect(result.unreadCount).toBe(0);
  });

  it('lista la bandeja del administrador y acepta el sobre `items`', async () => {
    transport.setHandler(() => ({ status: 200, data: { items: [thread] } }));

    const result = await fetchAdminChatThreads('e-1', { filter: 'pending' });

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/e-1/chat/threads');
    expect(request.params).toEqual({ filter: 'pending', limit: 50 });
    expect(result).toHaveLength(1);
    expect(result[0].viewer).toBe('admin');
  });

  it('lee un hilo ajeno por su ruta de sede y responde como admin', async () => {
    transport.setHandler((config) =>
      config.method === 'post'
        ? { status: 201, data: message }
        : { status: 200, data: thread },
    );

    await fetchAdminChatThread('e-1', 't-1');
    await sendAdminChatMessage('e-1', 't-1', 'Respuesta');
    await markAdminChatRead('e-1', 't-1', 'm-1');

    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/e-1/chat/threads/t-1',
      '/establishments/e-1/chat/threads/t-1/messages',
      '/establishments/e-1/chat/threads/t-1/read',
    ]);
  });

  it('normaliza un hilo sin id ni mensajes como hilo vacío', () => {
    const empty = normalizeChatThread({
      ...thread,
      id: null,
      lastMessage: null,
      context: null,
      messages: [],
      unreadCount: 0,
    });

    expect(empty.id).toBeNull();
    expect(empty.messages).toEqual([]);
    expect(empty.context).toBeNull();
  });

  it('rechaza una respuesta sin mensajes utilizables', () => {
    expect(() => normalizeChatThread({ status: 'open' })).toThrow(ApiError);
  });
});

describe('chat API: sesión', () => {
  it('descarta el mensaje si la cuenta cambia mientras la API responde', async () => {
    let account = 'first';
    transport.setHandler(async ({ url, method }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: account }, accessToken: account },
        };
      }
      if (path === '/auth/logout') return { status: 204 };
      if (path.endsWith('/messages') && method === 'post') {
        account = 'second';
        await login('second@example.test', 'password');
        return { status: 201, data: message };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login('first@example.test', 'password');
    try {
      await expect(
        sendAdminChatMessage('e-1', 't-1', 'Hola'),
      ).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/establishments/e-1/chat/threads/t-1/messages',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });
});
