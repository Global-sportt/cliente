/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingNotice } from '../../api/bookingNotices';
import { installTransport } from '../../api/testTransport';
import { ToastProvider } from '../ToastProvider';
import { BookingNoticeDialog } from './BookingNoticeDialog';

const permissions = vi.hoisted(() => ({ canConfirm: true, canCancel: true }));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'booking:confirm'
        ? permissions.canConfirm
        : code === 'booking:cancel'
          ? permissions.canCancel
          : true,
  }),
}));

afterEach(cleanup);

const notice: BookingNotice = {
  id: 'notice-1',
  kind: 'created',
  status: 'delivered',
  attempts: 1,
  failureReason: null,
  nextAttemptAt: null,
  establishmentId: 'est-1',
  bookingId: 'bk-1',
  bookingPublicCode: 'BK-1',
  space: { id: 'space-1', name: 'Cancha 1' },
  client: { id: 'player-1', displayName: 'Ana' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  totalMinor: '4500000',
  currency: 'COP',
  paymentMethod: 'cash',
  recipient: { role: 'staff', status: 'delivered', readAt: null },
  createdAt: '2026-12-04T19:00:00.000Z',
};

const booking = {
  id: 'bk-1',
  publicCode: 'BK-1',
  establishmentId: 'est-1',
  spaceId: 'space-1',
  playerId: 'player-1',
  createdByUserId: 'user-1',
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'pending_payment' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  currency: 'COP',
  expiresAt: null,
  createdAt: '2026-12-04T19:00:00.000Z',
  updatedAt: '2026-12-04T19:00:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

function renderDialog(onClose = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <BookingNoticeDialog
            notice={notice}
            establishmentId="est-1"
            timeZone="America/Bogota"
            onClose={onClose}
          />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

describe('BookingNoticeDialog', () => {
  beforeEach(() => {
    permissions.canConfirm = true;
    permissions.canCancel = true;
    vi.stubEnv('VITE_PAYMENT_FLOW_MOCK', '0');
    document.cookie = 'reservas_csrf=csrf-1';
    transport = installTransport((config) => {
      if (config.method === 'post' && config.url?.endsWith('/approve')) {
        return { status: 200, data: { ...booking, status: 'confirmed' } };
      }
      if (config.method === 'post' && config.url?.endsWith('/deny')) {
        return { status: 200, data: { ...booking, status: 'cancelled' } };
      }
      return { status: 200, data: booking };
    });
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllEnvs();
  });

  it('muestra el aviso y aprueba la reserva pendiente', async () => {
    const { onClose } = renderDialog();

    expect(await screen.findByText('Cancha 1')).toBeTruthy();
    expect(await screen.findByText('Pendiente de pago')).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('BK-1', { exact: false })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Aprobar reserva' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const approveRequest = transport.requests.find((request) =>
      request.url?.endsWith('/approve'),
    );
    expect(approveRequest?.url).toBe('/establishments/est-1/bookings/bk-1/approve');
    expect(approveRequest?.method).toBe('post');
    expect(await screen.findByText(/Reserva confirmada/)).toBeTruthy();
  });

  it('deniega una reserva confirmada y libera el horario', async () => {
    transport.setHandler((config) => {
      if (config.method === 'post' && config.url?.endsWith('/deny')) {
        return { status: 200, data: { ...booking, status: 'cancelled' } };
      }
      return { status: 200, data: { ...booking, status: 'confirmed' } };
    });
    const { onClose } = renderDialog();

    await screen.findByText('Confirmada');
    expect(screen.queryByRole('button', { name: 'Aprobar reserva' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Denegar reserva' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(
      transport.requests.some((request) =>
        request.url?.endsWith('/bookings/bk-1/deny'),
      ),
    ).toBe(true);
    expect(await screen.findByText(/horario volvió a quedar libre/)).toBeTruthy();
  });

  it('no ofrece acciones cuando la reserva ya está cancelada', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: { ...booking, status: 'cancelled' },
    }));
    renderDialog();

    expect(await screen.findByText('Cancelada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aprobar reserva' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Denegar reserva' })).toBeNull();
    expect(
      screen.getByText('La reserva ya no admite aprobar ni denegar.'),
    ).toBeTruthy();
  });

  it('oculta las acciones cuando el grupo no tiene la clave', async () => {
    permissions.canConfirm = false;
    permissions.canCancel = false;
    renderDialog();

    expect(await screen.findByText('Pendiente de pago')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aprobar reserva' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Denegar reserva' })).toBeNull();
    expect(
      screen.getByText('Tu grupo no puede aprobar ni denegar esta reserva.'),
    ).toBeTruthy();
  });
});
