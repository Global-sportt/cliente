import type { ChatMessage, ChatThread } from '../../../src/api/chat';

export const context = {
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

export function message(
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

export function thread(overrides: Partial<ChatThread> = {}): ChatThread {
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

export const makeClosedThread = () => ({
  readOnly: true,
  status: 'closed' as const,
  context: { ...context, status: 'cancelled' as const },
});

export const makeClosedThread2 = () => ({ readOnly: true, status: 'closed' as const, context: null });

export const makeChatPaymentLabel = () => ({ ...context, paymentStatus: null });

export const makeMessages = () => ([
  message('m-1', 'client'),
  message('m-2', 'admin'),
  message('m-3', 'client'),
]);

export const mockMessage = 'm-1';

export const mockMessage2 = 'm-2';

export const mockFormatChatTimestamp = '2026-12-13T18:00:00.000Z';

export const sampleData = {
  pendingPayment: 'pending_payment',
  confirmed: 'confirmed',
  checkedIn: 'checked_in',
  completed: 'completed',
  cancelled: 'cancelled',
  client: 'client',
  admin: 'admin',
  americaBogota: 'America/Bogota',
} as const;
