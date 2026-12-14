/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from '../api/testTransport';
import type { ChatMessage } from '../api/chat';
import { ClientChatPage } from './ClientChatPage';

const permissions = vi.hoisted(() => ({ canSend: true }));

vi.mock('../auth/usePermissions', () => ({
  usePermissions: () => ({
    isLoading: false,
    requirePermission: () => permissions.canSend,
  }),
}));

const establishment = {
  id: 'e-1',
  name: 'Sede Norte',
  timezone: 'America/Bogota',
};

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

function message(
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

let transport: ReturnType<typeof installTransport>;
let readOnly = false;
let thread = {
  id: 't-1',
  viewer: 'client',
  establishment,
  client: { id: 'c-1', displayName: 'Ana', avatarUrl: null },
  status: 'open',
  readOnly: false,
  unreadCount: 1,
  lastMessage: { id: 'm-1', body: 'Hola', senderRole: 'admin', createdAt: '2026-12-13T18:00:00.000Z' },
  context: context as typeof context | null,
  createdAt: '2026-12-13T17:00:00.000Z',
  updatedAt: '2026-12-13T18:00:00.000Z',
  messages: [message('m-1', 'admin', 'Hola'), message('m-2', 'client', 'Gracias')],
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/cuenta/chat/e-1']}>
        <Routes>
          <Route path="/cuenta/chat/:establishmentId" element={<ClientChatPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Navegación real entre dos sedes para probar el borrador de cada hilo. */
function ChatVenueSwitcher() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/cuenta/chat/e-2')}>
        Ir a Sede Sur
      </button>
      <button type="button" onClick={() => navigate('/cuenta/chat/e-1')}>
        Ir a Sede Norte
      </button>
      <Routes>
        <Route path="/cuenta/chat/:establishmentId" element={<ClientChatPage />} />
      </Routes>
    </>
  );
}

function renderSwitcher() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/cuenta/chat/e-1']}>
        <ChatVenueSwitcher />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  transport.restore();
});

beforeEach(() => {
  permissions.canSend = true;
  readOnly = false;
  document.cookie = 'reservas_csrf=csrf-1';
  thread = {
    ...thread,
    status: 'open',
    readOnly: false,
    unreadCount: 1,
    messages: [message('m-1', 'admin', 'Hola'), message('m-2', 'client', 'Gracias')],
    context,
  };

  transport = installTransport((config) => {
    const url = config.url ?? '';

    if (url.endsWith('/chat/thread/read')) {
      thread = {
        ...thread,
        unreadCount: 0,
        messages: thread.messages.map((item) =>
          item.senderRole === 'admin' ? { ...item, readAt: '2026-12-13T18:05:00.000Z' } : item,
        ),
      };
      return {
        status: 200,
        data: { threadId: 't-1', readAt: '2026-12-13T18:05:00.000Z', unreadCount: 0 },
      };
    }

    if (url.endsWith('/chat/thread/messages')) {
      const body = JSON.parse(String(config.data)).body as string;
      const created = message('m-3', 'client', body);
      thread = { ...thread, messages: [...thread.messages, created] };
      return { status: 201, data: created };
    }

    if (url.endsWith('/chat/thread')) {
      if (url.includes('/establishments/e-2/')) {
        return {
          status: 200,
          data: {
            ...thread,
            establishment: { ...establishment, id: 'e-2', name: 'Sede Sur' },
            unreadCount: 0,
          },
        };
      }
      return { status: 200, data: readOnly ? { ...thread, status: 'closed', readOnly: true } : thread };
    }

    return { status: 404, data: {} };
  });
});

describe('ClientChatPage', () => {
  it('muestra el contexto de la reserva y el hilo general', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.getByText('Cancha 1')).toBeTruthy();
    expect(screen.getAllByText('Confirmada').length).toBeGreaterThan(0);
    expect(screen.getByText(/Efectivo · Pendiente/)).toBeTruthy();
    expect(screen.getByText('Hola')).toBeTruthy();
    expect(screen.getByText('Gracias')).toBeTruthy();
  });

  it('marca leído hasta el último mensaje del administrador al abrir', async () => {
    renderPage();

    await waitFor(() =>
      expect(
        transport.requests.some((request) =>
          String(request.url).endsWith('/chat/thread/read'),
        ),
      ).toBe(true),
    );

    const read = transport.requests.find((request) =>
      String(request.url).endsWith('/chat/thread/read'),
    );
    expect(JSON.parse(String(read?.data))).toEqual({ lastMessageId: 'm-1' });
  });

  it('conserva el borrador de cada hilo al cambiar de sede', async () => {
    renderSwitcher();

    const field = await screen.findByLabelText('Mensaje');
    fireEvent.change(field, { target: { value: 'Solo para Sede Norte' } });

    fireEvent.click(screen.getByRole('button', { name: 'Ir a Sede Sur' }));
    expect(await screen.findByRole('heading', { name: 'Sede Sur' })).toBeTruthy();
    const surField = screen.getByLabelText('Mensaje') as HTMLTextAreaElement;
    expect(surField.value).toBe('');
    fireEvent.change(surField, { target: { value: 'Solo para Sede Sur' } });

    fireEvent.click(screen.getByRole('button', { name: 'Ir a Sede Norte' }));
    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect((screen.getByLabelText('Mensaje') as HTMLTextAreaElement).value).toBe(
      'Solo para Sede Norte',
    );
  });

  it('envía un mensaje y conserva el hilo actualizado', async () => {
    renderPage();

    const field = await screen.findByLabelText('Mensaje');
    fireEvent.change(field, { target: { value: '  ¿Hay lugar el sábado?  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('¿Hay lugar el sábado?')).toBeTruthy();

    const sent = transport.requests.find((request) =>
      String(request.url).endsWith('/chat/thread/messages'),
    );
    expect(JSON.parse(String(sent?.data))).toEqual({
      body: '¿Hay lugar el sábado?',
    });
  });

  it('oculta el compositor cuando el hilo está en solo lectura', async () => {
    readOnly = true;
    renderPage();

    expect(
      await screen.findByText(/no admite mensajes nuevos/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Mensaje')).toBeNull();
  });

  it('oculta el compositor sin chat:send y lo explica', async () => {
    permissions.canSend = false;
    renderPage();

    expect(
      await screen.findByText(/No tienes permiso para responder/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Mensaje')).toBeNull();
  });
});
