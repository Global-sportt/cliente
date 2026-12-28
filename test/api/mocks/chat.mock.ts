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

export const makeHttp200Thread = () => ({ status: 200, data: thread });

export const mockEId = 'e-1';

export const makeHttp201Response = () => ({ status: 201, data: { ...message, senderRole: 'client' } });

export const makeHttp200ThreadId = () => ({
  status: 200,
  data: { threadId: 't-1', readAt: '2026-12-13T18:05:00.000Z', unreadCount: 0 },
});

export const mockMarkClientChatRead = 'm-1';

export const makeHttp200Items = () => ({ status: 200, data: { items: [thread] } });

export const makeAdminChatThreadsInput = () => ({ filter: 'pending' as const });

export const makeHttp201Message = () => ({ status: 201, data: message });

export const mockTId = 't-1';

export const makeChatThreadInput = () => ({
  ...thread,
  id: null,
  lastMessage: null,
  context: null,
  messages: [],
  unreadCount: 0,
});

export const makeOpenNormalizeChatThread = () => ({ status: 'open' as const });

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'second@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'first@example.test';

export const sampleData = {
  hola: 'Hola',
  respuesta: 'Respuesta',
} as const;
