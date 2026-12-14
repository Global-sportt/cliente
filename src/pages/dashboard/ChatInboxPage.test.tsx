/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage, ChatThread } from '../../api/chat';
import { installTransport } from '../../api/testTransport';
import { ChatInboxPage } from './ChatInboxPage';

const venue = vi.hoisted(() => ({ establishmentId: 'e-1' as string | null }));
const permissions = vi.hoisted(() => ({ canRead: true, canReply: true }));

vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: venue.establishmentId,
    venues: [],
    pendingEstablishments: false,
    timeZone: 'America/Bogota',
  }),
}));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    isLoading: false,
    requirePermission: (code: string) =>
      code === 'chat:read' ? permissions.canRead : permissions.canReply,
  }),
}));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => <span>Sede</span>,
}));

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

function message(id: string, senderRole: 'client' | 'admin', body: string): ChatMessage {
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

function thread(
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

let transport: ReturnType<typeof installTransport>;
let threads: Record<string, ChatThread>;

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const tree = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ChatInboxPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree());
  return { rerender: () => view.rerender(tree()), client };
}

afterEach(() => {
  cleanup();
  transport.restore();
});

beforeEach(() => {
  venue.establishmentId = 'e-1';
  permissions.canRead = true;
  permissions.canReply = true;
  document.cookie = 'reservas_csrf=csrf-1';

  threads = {
    't-1': thread('t-1', 'Ana'),
    't-2': thread('t-2', 'Beto'),
    't-9': thread('t-9', 'Carla', {
      establishment: { id: 'e-2', name: 'Sede Sur', timezone: 'America/Bogota' },
    }),
  };

  transport = installTransport((config) => {
    const url = config.url ?? '';

    if (url.endsWith('/chat/threads/read') || url.endsWith('/read')) {
      const threadId = url.split('/chat/threads/')[1]?.replace('/read', '') ?? '';
      const current = threads[threadId];
      if (current) {
        threads[threadId] = {
          ...current,
          unreadCount: 0,
          messages: current.messages.map((item) =>
            item.senderRole === 'client'
              ? { ...item, readAt: '2026-12-13T18:05:00.000Z' }
              : item,
          ),
        };
      }
      return {
        status: 200,
        data: { threadId, readAt: '2026-12-13T18:05:00.000Z', unreadCount: 0 },
      };
    }

    if (url.endsWith('/messages')) {
      const threadId = url.split('/chat/threads/')[1]?.replace('/messages', '') ?? '';
      const body = JSON.parse(String(config.data)).body as string;
      const created = message('m-2', 'admin', body);
      const current = threads[threadId];
      if (current) {
        threads[threadId] = {
          ...current,
          messages: [...current.messages, created],
          lastMessage: {
            id: created.id,
            body,
            senderRole: 'admin',
            createdAt: created.createdAt,
          },
        };
      }
      return { status: 201, data: created };
    }

    if (url.includes('/chat/threads/')) {
      const threadId = url.split('/chat/threads/')[1] ?? '';
      const current = threads[threadId];
      return current
        ? { status: 200, data: current }
        : { status: 404, data: { code: 'CHAT_THREAD_NOT_FOUND' } };
    }

    if (url.endsWith('/chat/threads')) {
      const found = Object.values(threads).filter(
        (item) =>
          item.establishment.id === venue.establishmentId &&
          item.client.displayName !== null,
      );
      return { status: 200, data: { items: found } };
    }

    return { status: 404, data: {} };
  });
});

describe('ChatInboxPage', () => {
  it('lista pendientes de la sede y abre el hilo con contexto', async () => {
    renderPage();

    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('Beto')).toBeTruthy();
    expect(screen.queryByText('Carla')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Ana/ }));

    expect(await screen.findByRole('heading', { name: 'Ana' })).toBeTruthy();
    expect(screen.getByText('Cancha 1')).toBeTruthy();
    expect(screen.getAllByText('Confirmada').length).toBeGreaterThan(0);
    expect(screen.getByText(/Efectivo/)).toBeTruthy();

    await waitFor(() =>
      expect(
        transport.requests.some((request) =>
          String(request.url).endsWith('/chat/threads/t-1/read'),
        ),
      ).toBe(true),
    );
    const read = transport.requests.find((request) =>
      String(request.url).endsWith('/chat/threads/t-1/read'),
    );
    expect(JSON.parse(String(read?.data))).toEqual({ lastMessageId: 'm-1' });
  });

  it('responde como administrador y refresca la bandeja', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Ana/ }));
    const field = await screen.findByLabelText('Mensaje');
    fireEvent.change(field, { target: { value: 'Sí, hay lugar.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('Sí, hay lugar.')).toBeTruthy();
    const sent = transport.requests.find((request) =>
      String(request.url).endsWith('/chat/threads/t-1/messages'),
    );
    expect(JSON.parse(String(sent?.data))).toEqual({ body: 'Sí, hay lugar.' });

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() =>
      expect(
        transport.requests.filter((request) =>
          String(request.url).endsWith('/chat/threads'),
        ).length,
      ).toBeGreaterThan(1),
    );
  });

  it('conserva el borrador de cada conversación y lo envía a su hilo', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Ana/ }));
    fireEvent.change(await screen.findByLabelText('Mensaje'), {
      target: { value: 'Solo para Ana' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Beto/ }));
    const betoField = (await screen.findByLabelText('Mensaje')) as HTMLTextAreaElement;
    expect(betoField.value).toBe('');
    fireEvent.change(betoField, { target: { value: 'Solo para Beto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() =>
      expect(
        transport.requests.some((request) =>
          String(request.url).endsWith('/chat/threads/t-2/messages'),
        ),
      ).toBe(true),
    );
    const sent = transport.requests.find((request) =>
      String(request.url).endsWith('/chat/threads/t-2/messages'),
    );
    expect(JSON.parse(String(sent?.data))).toEqual({ body: 'Solo para Beto' });
    expect(
      transport.requests.some((request) =>
        String(request.url).endsWith('/chat/threads/t-1/messages'),
      ),
    ).toBe(false);

    // Volver al hilo anterior recupera su borrador, no el del último abierto.
    fireEvent.click(screen.getByRole('button', { name: /Ana/ }));
    expect(await screen.findByDisplayValue('Solo para Ana')).toBeTruthy();
  });

  it('deja el hilo en solo lectura cuando la reserva se canceló', async () => {
    threads['t-1'] = thread('t-1', 'Ana', {
      status: 'closed',
      readOnly: true,
      unreadCount: 0,
      context: { ...context, status: 'cancelled' },
      messages: [message('m-1', 'client', 'Hola')],
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Ana/ }));

    expect(await screen.findByText(/no admite mensajes nuevos/)).toBeTruthy();
    expect(screen.queryByLabelText('Mensaje')).toBeNull();
  });

  it('oculta el compositor sin chat:send', async () => {
    permissions.canReply = false;
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Ana/ }));

    expect(
      await screen.findByText(/No tienes permiso para responder/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Mensaje')).toBeNull();
  });

  it('al cambiar de sede descarta los hilos de la anterior', async () => {
    const view = renderPage();

    expect(await screen.findByText('Ana')).toBeTruthy();

    venue.establishmentId = 'e-2';
    view.rerender();

    expect(await screen.findByText('Carla')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Ana')).toBeNull());
    expect(
      transport.requests.some((request) =>
        String(request.url).includes('/establishments/e-2/chat/threads'),
      ),
    ).toBe(true);
  });
});
