const message = (id: string) => ({
  id,
  threadId: 't-1',
  body: 'hola',
  senderRole: 'client',
  author: { id: 'u-1' },
  createdAt: '2026-12-13T10:00:00.000Z',
  readAt: null,
});

export const makeChatThreadInput = () => ({
  id: null,
  messages: [message('m-1'), { ...message('m-2'), threadId: 42 }],
  context: { bookingId: 'b-1', paymentStatus: 'pending' as const },
});

export const makeChatThreadInput2 = () => ({
  id: 't-1',
  messages: 'no',
  context: { paymentStatus: 'weird' as const },
});

export const mockTId = 't-1';

export const mockBookingId = 'b-1';

export const makeChatThreadListInput = () => ([{ id: 't-1' }]);

export const makeChatThreadListInput2 = () => ({ items: [{ id: 't-2' }] });

export const makeChatThreadListInput3 = () => ({ items: 'no' });

export const makeHttp201Id = () => ({
  status: 201,
  data: { id: 'm-1', threadId: 't-1' },
});

export const mockSendClientChatMessage = 'est-1';

export const makeHttp200Items = () => ({ status: 200, data: { items: [] } });

export const makeAdminChatThreadsInput = () => ({ filter: 'all' as const, limit: 5 });

export const sampleData = {
  hola: 'hola',
} as const;
