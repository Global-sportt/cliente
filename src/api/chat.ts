import { ApiError, requestForCurrentSession } from './client';
import type { BookingStatus, PaymentMethod } from './bookings';

/**
 * Chat cliente ↔ sede. Contrato congelado en `docs/cu-chat.md` (copia en
 * `/tmp/cu-chat.md`): el hilo general es por (cliente, sede) y no transporta
 * los mensajes del chat por reserva.
 */

export type ChatSenderRole = 'client' | 'admin';
export type ChatThreadStatus = 'open' | 'closed';
export type ChatViewer = 'client' | 'admin';
export type ChatPaymentStatus =
  | 'pending'
  | 'paid'
  | 'refunded'
  | 'not_required';

export interface ChatBookingContext {
  bookingId: string;
  publicCode: string;
  space: { id: string; name: string };
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: ChatPaymentStatus | null;
  totalMinor: string;
  currency: string;
}

export interface ChatMessageAuthor {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  body: string;
  senderRole: ChatSenderRole;
  author: ChatMessageAuthor;
  createdAt: string;
  readAt: string | null;
}

export interface ChatLastMessage {
  id: string;
  body: string;
  senderRole: ChatSenderRole;
  createdAt: string;
}

export interface ChatThread {
  id: string | null;
  viewer: ChatViewer;
  establishment: { id: string; name: string; timezone: string };
  client: { id: string; displayName: string | null; avatarUrl: string | null };
  status: ChatThreadStatus;
  readOnly: boolean;
  unreadCount: number;
  lastMessage: ChatLastMessage | null;
  context: ChatBookingContext | null;
  createdAt: string | null;
  updatedAt: string | null;
  messages: ChatMessage[];
}

export interface ChatThreadSummary {
  id: string;
  viewer: ChatViewer;
  establishment: { id: string; name: string; timezone: string };
  client: { id: string; displayName: string | null; avatarUrl: string | null };
  status: ChatThreadStatus;
  readOnly: boolean;
  unreadCount: number;
  lastMessage: ChatLastMessage | null;
  context: ChatBookingContext | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ChatReadResult {
  threadId: string;
  readAt: string;
  unreadCount: number;
}

export interface AdminChatFilter {
  filter?: 'pending' | 'all';
  limit?: number;
}

export const chatKeys = {
  root: ['chat'] as const,
  clientThread: (establishmentId: string) =>
    ['chat', 'thread', establishmentId] as const,
  adminInbox: (establishmentId: string, filter: 'pending' | 'all') =>
    ['chat', 'inbox', establishmentId, filter] as const,
  adminThread: (establishmentId: string, threadId: string) =>
    ['chat', 'admin-thread', establishmentId, threadId] as const,
};

export function chatContractError(): ApiError {
  return new ApiError(502, {
    status: 502,
    code: 'CHAT_CONTRACT_INVALID',
    message: 'La API devolvió un contrato de chat inválido.',
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function normalizeAuthor(value: unknown): ChatMessageAuthor {
  const author = asRecord(value);
  return {
    id: text(author?.id),
    displayName: nullableText(author?.displayName),
    avatarUrl: nullableText(author?.avatarUrl),
  };
}

function normalizeMessage(value: unknown): ChatMessage {
  const message = asRecord(value);
  if (!message || typeof message.id !== 'string' || typeof message.body !== 'string') {
    throw chatContractError();
  }

  return {
    id: message.id,
    threadId: text(message.threadId),
    body: message.body,
    senderRole: message.senderRole === 'admin' ? 'admin' : 'client',
    author: normalizeAuthor(message.author),
    createdAt: text(message.createdAt),
    readAt: nullableText(message.readAt),
  };
}

function normalizeLastMessage(value: unknown): ChatLastMessage | null {
  const last = asRecord(value);
  if (!last || typeof last.id !== 'string') return null;
  return {
    id: last.id,
    body: text(last.body),
    senderRole: last.senderRole === 'admin' ? 'admin' : 'client',
    createdAt: text(last.createdAt),
  };
}

function normalizeContext(value: unknown): ChatBookingContext | null {
  const context = asRecord(value);
  if (!context || typeof context.bookingId !== 'string') return null;

  const space = asRecord(context.space);
  const paymentStatus = context.paymentStatus;

  return {
    bookingId: context.bookingId,
    publicCode: text(context.publicCode),
    space: {
      id: text(space?.id),
      name: text(space?.name),
    },
    startsAt: text(context.startsAt),
    endsAt: text(context.endsAt),
    status: text(context.status, 'pending_payment') as BookingStatus,
    paymentMethod: text(context.paymentMethod, 'cash') as PaymentMethod,
    paymentStatus:
      paymentStatus === 'pending' ||
      paymentStatus === 'paid' ||
      paymentStatus === 'refunded' ||
      paymentStatus === 'not_required'
        ? paymentStatus
        : null,
    totalMinor: text(context.totalMinor, '0'),
    currency: text(context.currency, 'COP'),
  };
}

function normalizeEstablishment(
  value: unknown,
): { id: string; name: string; timezone: string } {
  const establishment = asRecord(value);
  return {
    id: text(establishment?.id),
    name: text(establishment?.name, 'Sede'),
    timezone: text(establishment?.timezone, 'America/Bogota'),
  };
}

function normalizeClient(
  value: unknown,
): { id: string; displayName: string | null; avatarUrl: string | null } {
  const client = asRecord(value);
  return {
    id: text(client?.id),
    displayName: nullableText(client?.displayName),
    avatarUrl: nullableText(client?.avatarUrl),
  };
}

function normalizeSummary(value: unknown, viewer: ChatViewer): ChatThreadSummary {
  const thread = asRecord(value);
  if (!thread || typeof thread.id !== 'string') throw chatContractError();

  const status: ChatThreadStatus = thread.status === 'closed' ? 'closed' : 'open';

  return {
    id: thread.id,
    viewer,
    establishment: normalizeEstablishment(thread.establishment),
    client: normalizeClient(thread.client),
    status,
    readOnly: thread.readOnly === true || status === 'closed',
    unreadCount:
      typeof thread.unreadCount === 'number' && thread.unreadCount > 0
        ? Math.floor(thread.unreadCount)
        : 0,
    lastMessage: normalizeLastMessage(thread.lastMessage),
    context: normalizeContext(thread.context),
    createdAt: nullableText(thread.createdAt),
    updatedAt: nullableText(thread.updatedAt),
  };
}

export function normalizeChatThread(
  value: unknown,
  viewer: ChatViewer = 'client',
): ChatThread {
  const thread = asRecord(value);
  if (!thread) throw chatContractError();

  const summary = normalizeSummary(
    thread.id === null ? { ...thread, id: 'pending' } : thread,
    viewer,
  );
  const messages = Array.isArray(thread.messages)
    ? thread.messages.map(normalizeMessage)
    : [];

  return {
    ...summary,
    id: typeof thread.id === 'string' ? thread.id : null,
    viewer,
    messages,
  };
}

export function normalizeChatThreadList(
  value: unknown,
  viewer: ChatViewer = 'admin',
): ChatThreadSummary[] {
  const data = Array.isArray(value)
    ? value
    : Array.isArray(asRecord(value)?.items)
      ? (asRecord(value)!.items as unknown[])
      : null;
  if (!data) throw chatContractError();
  return data.map((item) => normalizeSummary(item, viewer));
}

function establishmentPath(establishmentId: string, suffix: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}${suffix}`;
}

export function fetchClientChatThread(
  establishmentId: string,
): Promise<ChatThread> {
  return requestForCurrentSession<unknown>(establishmentPath(establishmentId, '/chat/thread')).then(
    (data) => normalizeChatThread(data, 'client'),
  );
}

export function sendClientChatMessage(
  establishmentId: string,
  body: string,
): Promise<ChatMessage> {
  return requestForCurrentSession<unknown>(
    establishmentPath(establishmentId, '/chat/thread/messages'),
    { method: 'POST', data: { body } },
  ).then(normalizeMessage);
}

export function markClientChatRead(
  establishmentId: string,
  lastMessageId: string,
): Promise<ChatReadResult> {
  return requestForCurrentSession<ChatReadResult>(
    establishmentPath(establishmentId, '/chat/thread/read'),
    { method: 'POST', data: { lastMessageId } },
  );
}

export function fetchAdminChatThreads(
  establishmentId: string,
  query: AdminChatFilter = {},
): Promise<ChatThreadSummary[]> {
  const filter = query.filter ?? 'pending';
  return requestForCurrentSession<unknown>(establishmentPath(establishmentId, '/chat/threads'), {
    params: {
      filter,
      limit: query.limit ?? 50,
    },
  }).then((data) => normalizeChatThreadList(data, 'admin'));
}

export function fetchAdminChatThread(
  establishmentId: string,
  threadId: string,
): Promise<ChatThread> {
  return requestForCurrentSession<unknown>(
    establishmentPath(
      establishmentId,
      `/chat/threads/${encodeURIComponent(threadId)}`,
    ),
  ).then((data) => normalizeChatThread(data, 'admin'));
}

export function sendAdminChatMessage(
  establishmentId: string,
  threadId: string,
  body: string,
): Promise<ChatMessage> {
  return requestForCurrentSession<unknown>(
    establishmentPath(
      establishmentId,
      `/chat/threads/${encodeURIComponent(threadId)}/messages`,
    ),
    { method: 'POST', data: { body } },
  ).then(normalizeMessage);
}

export function markAdminChatRead(
  establishmentId: string,
  threadId: string,
  lastMessageId: string,
): Promise<ChatReadResult> {
  return requestForCurrentSession<ChatReadResult>(
    establishmentPath(
      establishmentId,
      `/chat/threads/${encodeURIComponent(threadId)}/read`,
    ),
    { method: 'POST', data: { lastMessageId } },
  );
}
