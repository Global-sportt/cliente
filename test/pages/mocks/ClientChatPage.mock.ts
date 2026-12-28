import type { ChatMessage } from '../../../src/api/chat';

export const establishment = {
  id: 'e-1',
  name: 'Sede Norte',
  timezone: 'America/Bogota',
};

export const context = {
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

export function message(
  id: string,
  senderRole: 'client' | 'admin',
  body: string,
): ChatMessage {
  return {
    id,
    threadId: 't-1',
    body,
    senderRole,
    author: { id: 'u-1', displayName: senderRole === 'admin' ? 'Admin' : 'Ana', avatarUrl: null },
    createdAt: '2026-12-13T18:00:00.000Z',
    readAt: null,
  };
}

export const mockTId = 't-1';

export const makeClient = () => ({ id: 'c-1', displayName: 'Ana', avatarUrl: null });

export const makeLastMessage = () => ({ id: 'm-1', body: 'Hola', senderRole: 'admin', createdAt: '2026-12-13T18:00:00.000Z' });

export const mockCreatedAt = '2026-12-13T17:00:00.000Z';

export const mockUpdatedAt = '2026-12-13T18:00:00.000Z';

export const makeMessages = () => ([message('m-1', 'admin', 'Hola'), message('m-2', 'client', 'Gracias')]);

export const makeCases = () => (['/cuenta/chat/e-1']);

export const mockNavigate = '/cuenta/chat/e-2';

export const mockNavigate2 = '/cuenta/chat/e-1';

export const mockReadAt = '2026-12-13T18:05:00.000Z';

export const makeHttp200ThreadId = () => ({
  status: 200,
  data: { threadId: 't-1', readAt: '2026-12-13T18:05:00.000Z', unreadCount: 0 },
});

export const mockMessage = 'm-3';

export const makeEstablishment = () => ({ ...establishment, id: 'e-2', name: 'Sede Sur' });

export const makeHttp404Response = () => ({ status: 404, data: {} });

export const makeInput = () => ({ target: { value: 'Solo para Sede Norte' } });

export const makeInput2 = () => ({ target: { value: 'Solo para Sede Sur' } });

export const makeInput3 = () => ({ target: { value: '  ¿Hay lugar el sábado?  ' } });

export const sampleData = {
  status: 'open',
  client: 'client',
  status2: 'closed',
} as const;
