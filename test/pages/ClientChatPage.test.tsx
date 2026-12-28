/** @vitest-environment jsdom */
import {
  sampleData,
  establishment,
  context,
  message,
  mockTId,
  makeClient,
  makeLastMessage,
  mockCreatedAt,
  mockUpdatedAt,
  makeMessages,
  makeCases,
  mockNavigate,
  mockNavigate2,
  mockReadAt,
  makeHttp200ThreadId,
  mockMessage,
  makeEstablishment,
  makeHttp404Response,
  makeInput,
  makeInput2,
  makeInput3,
} from './mocks/ClientChatPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from '../api/mocks/testTransport.mock';

import { ClientChatPage } from '../../src/pages/ClientChatPage';

const permissions = vi.hoisted(() => ({ canSend: true }));

vi.mock('../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    isLoading: false,
    requirePermission: () => permissions.canSend,
  }),
}));

let transport: ReturnType<typeof installTransport>;
let readOnly = false;
let thread = {
  id: mockTId,
  viewer: 'client',
  establishment,
  client: makeClient(),
  status: sampleData.status,
  readOnly: false,
  unreadCount: 1,
  lastMessage: makeLastMessage(),
  context: context as typeof context | null,
  createdAt: mockCreatedAt,
  updatedAt: mockUpdatedAt,
  messages: makeMessages(),
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={makeCases()}>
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
      <button type="button" onClick={() => navigate(mockNavigate)}>
        Ir a Sede Sur
      </button>
      <button type="button" onClick={() => navigate(mockNavigate2)}>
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
      <MemoryRouter initialEntries={makeCases()}>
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
    status: sampleData.status,
    readOnly: false,
    unreadCount: 1,
    messages: makeMessages(),
    context,
  };

  transport = installTransport((config) => {
    const url = config.url ?? '';

    if (url.endsWith('/chat/thread/read')) {
      thread = {
        ...thread,
        unreadCount: 0,
        messages: thread.messages.map((item) =>
          item.senderRole === 'admin' ? { ...item, readAt: mockReadAt } : item,
        ),
      };
      return makeHttp200ThreadId();
    }

    if (url.endsWith('/chat/thread/messages')) {
      const body = JSON.parse(String(config.data)).body as string;
      const created = message(mockMessage, sampleData.client, body);
      thread = { ...thread, messages: [...thread.messages, created] };
      return { status: 201, data: created };
    }

    if (url.endsWith('/chat/thread')) {
      if (url.includes('/establishments/e-2/')) {
        return {
          status: 200,
          data: {
            ...thread,
            establishment: makeEstablishment(),
            unreadCount: 0,
          },
        };
      }
      return { status: 200, data: readOnly ? { ...thread, status: sampleData.status2, readOnly: true } : thread };
    }

    return makeHttp404Response();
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
    fireEvent.change(field, makeInput());

    fireEvent.click(screen.getByRole('button', { name: 'Ir a Sede Sur' }));
    expect(await screen.findByRole('heading', { name: 'Sede Sur' })).toBeTruthy();
    const surField = screen.getByLabelText('Mensaje') as HTMLTextAreaElement;
    expect(surField.value).toBe('');
    fireEvent.change(surField, makeInput2());

    fireEvent.click(screen.getByRole('button', { name: 'Ir a Sede Norte' }));
    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect((screen.getByLabelText('Mensaje') as HTMLTextAreaElement).value).toBe(
      'Solo para Sede Norte',
    );
  });

  it('envía un mensaje y conserva el hilo actualizado', async () => {
    renderPage();

    const field = await screen.findByLabelText('Mensaje');
    fireEvent.change(field, makeInput3());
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
