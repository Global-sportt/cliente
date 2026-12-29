import type { ChatMessage, ChatThread } from '../../../../src/api/chat';

const context = {
  bookingId: 'b-1',
  publicCode: 'BK-1',
  space: { id: 's-1', name: 'Cancha 1' },
  startsAt: '2026-12-20T14:00:00.000Z',
  endsAt: '2026-12-20T15:00:00.000Z',
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  paymentStatus: 'pending' as const,
  totalMinor: '25000',
  currency: 'COP',
};

export function message(id: string, senderRole: 'client' | 'admin', body: string): ChatMessage {
  return {
    id,
    threadId: 't-1',
    body,
    senderRole,
    author: { id: 'u-1', displayName: senderRole === 'client' ? 'Ana' : 'Admin', avatarUrl: null },
    createdAt: '2026-12-13T18:00:00.000Z',
    readAt: null,
  };
}

export function thread(
  id: string,
  client: string,
  overrides: Partial<ChatThread> = {},
): ChatThread {
  return {
    id,
    viewer: 'admin',
    establishment: { id: 'e-1', name: 'Sede Norte', timezone: 'America/Bogota' },
    client: { id: `c-${id}`, displayName: client, avatarUrl: null },
    status: 'open',
    readOnly: false,
    unreadCount: 1,
    lastMessage: { id: 'm-1', body: 'Hola', senderRole: 'client', createdAt: '2026-12-13T18:00:00.000Z' },
    context,
    createdAt: '2026-12-13T17:00:00.000Z',
    updatedAt: '2026-12-13T18:00:00.000Z',
    messages: [message('m-1', 'client', 'Hola')],
    ...overrides,
  };
}

export const mockEstablishmentId = 'e-1';

export const makeThreads = () => ({
  't-1': thread('t-1', 'Ana'),
  't-2': thread('t-2', 'Beto'),
  't-9': thread('t-9', 'Carla', {
    establishment: { id: 'e-2', name: 'Sede Sur', timezone: 'America/Bogota' },
  }),
});

export const mockReadAt = '2026-12-13T18:05:00.000Z';

export const mockMessage = 'm-2';

export const makeChatThreadNotFoundError = () => ({ status: 404, data: { code: 'CHAT_THREAD_NOT_FOUND' as const } });

export const makeHttp404Response = () => ({ status: 404, data: {} });

export const makeInput = () => ({ target: { value: 'Sí, hay lugar.' } });

export const makeMensajeInput = () => ({
  target: { value: 'Solo para Ana' },
});

export const makeInput2 = () => ({ target: { value: 'Solo para Beto' } });

export const mockThread = 't-1';

export const makeClosedThread = () => ({
  status: 'closed' as const,
  readOnly: true,
  unreadCount: 0,
  context: { ...context, status: 'cancelled' as const },
  messages: [message('m-1', 'client', 'Hola')],
});

export const mockEstablishmentId2 = 'e-2';

export const sampleData = {
  admin: 'admin',
  ana: 'Ana',
} as const;
