/** @vitest-environment jsdom */
import {
  sampleData,
  message,
  thread,
  mockEstablishmentId,
  makeThreads,
  mockReadAt,
  mockMessage,
  makeChatThreadNotFoundError,
  makeHttp404Response,
  makeInput,
  makeMensajeInput,
  makeInput2,
  mockThread,
  makeClosedThread,
  mockEstablishmentId2,
} from './mocks/ChatInboxPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatThread } from '../../../src/api/chat';
import { installTransport } from '../../api/mocks/testTransport.mock';
import { ChatInboxPage } from '../../../src/pages/dashboard/ChatInboxPage';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const venue = vi.hoisted(() => ({ establishmentId: 'e-1' as string | null }));
const permissions = vi.hoisted(() => ({ canRead: true, canReply: true }));

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: venue.establishmentId,
    venues: [],
    pendingEstablishments: false,
    timeZone: initialStateData.timeZone,
  }),
}));

vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    isLoading: false,
    requirePermission: (code: string) =>
      code === 'chat:read' ? permissions.canRead : permissions.canReply,
  }),
}));

vi.mock('../../../src/components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => <span>Sede</span>,
}));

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
  venue.establishmentId = mockEstablishmentId;
  permissions.canRead = true;
  permissions.canReply = true;
  document.cookie = 'reservas_csrf=csrf-1';

  threads = makeThreads();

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
              ? { ...item, readAt: mockReadAt }
              : item,
          ),
        };
      }
      return {
        status: 200,
        data: { threadId, readAt: mockReadAt, unreadCount: 0 },
      };
    }

    if (url.endsWith('/messages')) {
      const threadId = url.split('/chat/threads/')[1]?.replace('/messages', '') ?? '';
      const body = JSON.parse(String(config.data)).body as string;
      const created = message(mockMessage, sampleData.admin, body);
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
        : makeChatThreadNotFoundError();
    }

    if (url.endsWith('/chat/threads')) {
      const found = Object.values(threads).filter(
        (item) =>
          item.establishment.id === venue.establishmentId &&
          item.client.displayName !== null,
      );
      return { status: 200, data: { items: found } };
    }

    return makeHttp404Response();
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
    fireEvent.change(field, makeInput());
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
    fireEvent.change(await screen.findByLabelText('Mensaje'), makeMensajeInput());

    fireEvent.click(screen.getByRole('button', { name: /Beto/ }));
    const betoField = (await screen.findByLabelText('Mensaje')) as HTMLTextAreaElement;
    expect(betoField.value).toBe('');
    fireEvent.change(betoField, makeInput2());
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
    threads['t-1'] = thread(mockThread, sampleData.ana, makeClosedThread());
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

    venue.establishmentId = mockEstablishmentId2;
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
