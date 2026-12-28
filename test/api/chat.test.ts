/** @vitest-environment jsdom */
import {
  sampleData,
  makeHttp200Thread,
  mockEId,
  makeHttp201Response,
  makeHttp200ThreadId,
  mockMarkClientChatRead,
  makeHttp200Items,
  makeAdminChatThreadsInput,
  makeHttp201Message,
  mockTId,
  makeChatThreadInput,
  makeOpenNormalizeChatThread,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  mockEmail2,
} from './mocks/chat.mock';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, login, logout } from '../../src/api/client';
import {
  fetchAdminChatThread,
  fetchAdminChatThreads,
  fetchClientChatThread,
  markAdminChatRead,
  markClientChatRead,
  normalizeChatThread,
  sendAdminChatMessage,
  sendClientChatMessage,
} from '../../src/api/chat';
import { installTransport } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  document.cookie = 'reservas_csrf=csrf-1';
  transport = installTransport(() => (makeHttp200Thread()));
});

afterEach(() => {
  transport.restore();
});

describe('chat API', () => {
  it('lee el hilo general del cliente y normaliza el contrato', async () => {
    const result = await fetchClientChatThread(mockEId);

    expect(transport.requests[0].url).toBe('/establishments/e-1/chat/thread');
    expect(result.viewer).toBe('client');
    expect(result.readOnly).toBe(false);
    expect(result.context?.space.name).toBe('Cancha 1');
    expect(result.messages[0].senderRole).toBe('admin');
  });

  it('envía el mensaje del cliente con el cuerpo recortado por la API', async () => {
    transport.setHandler(() => (makeHttp201Response()));
    const result = await sendClientChatMessage(mockEId, sampleData.hola);

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/e-1/chat/thread/messages');
    expect(request.method).toBe('post');
    expect(JSON.parse(String(request.data))).toEqual({ body: 'Hola' });
    expect(result.senderRole).toBe('client');
  });

  it('marca leído hasta el último mensaje indicado', async () => {
    transport.setHandler(() => (makeHttp200ThreadId()));

    const result = await markClientChatRead(mockEId, mockMarkClientChatRead);

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/e-1/chat/thread/read');
    expect(JSON.parse(String(request.data))).toEqual({ lastMessageId: 'm-1' });
    expect(result.unreadCount).toBe(0);
  });

  it('lista la bandeja del administrador y acepta el sobre `items`', async () => {
    transport.setHandler(() => (makeHttp200Items()));

    const result = await fetchAdminChatThreads(mockEId, makeAdminChatThreadsInput());

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/e-1/chat/threads');
    expect(request.params).toEqual({ filter: 'pending', limit: 50 });
    expect(result).toHaveLength(1);
    expect(result[0].viewer).toBe('admin');
  });

  it('lee un hilo ajeno por su ruta de sede y responde como admin', async () => {
    transport.setHandler((config) =>
      config.method === 'post'
        ? makeHttp201Message()
        : makeHttp200Thread(),
    );

    await fetchAdminChatThread(mockEId, mockTId);
    await sendAdminChatMessage(mockEId, mockTId, sampleData.respuesta);
    await markAdminChatRead(mockEId, mockTId, mockMarkClientChatRead);

    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/e-1/chat/threads/t-1',
      '/establishments/e-1/chat/threads/t-1/messages',
      '/establishments/e-1/chat/threads/t-1/read',
    ]);
  });

  it('normaliza un hilo sin id ni mensajes como hilo vacío', () => {
    const empty = normalizeChatThread(makeChatThreadInput());

    expect(empty.id).toBeNull();
    expect(empty.messages).toEqual([]);
    expect(empty.context).toBeNull();
  });

  it('rechaza una respuesta sin mensajes utilizables', () => {
    expect(() => normalizeChatThread(makeOpenNormalizeChatThread())).toThrow(ApiError);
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
      if (path === '/auth/logout') return makeHttp204Response();
      if (path.endsWith('/messages') && method === 'post') {
        account = 'second';
        await login(mockEmail, mockPassword);
        return makeHttp201Message();
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail2, mockPassword);
    try {
      await expect(
        sendAdminChatMessage(mockEId, mockTId, sampleData.hola),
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
