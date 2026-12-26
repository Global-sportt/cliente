/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { requestForCurrentSession } from '../../api/client';
import { reportTransfer } from '../../api/subscriptions';
import { MasterTransfers, ReportTransfer } from './Transfers';

vi.mock('../../api/client', () => ({ requestForCurrentSession: vi.fn() }));
vi.mock('../../api/subscriptions', () => ({ reportTransfer: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('el reporte solo envía período y referencia, sin permitir importes ni tarjetas', async () => {
  const refresh = vi.fn();
  vi.mocked(reportTransfer).mockResolvedValue({ id: 'abc', status: 'pending' });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportTransfer
        venue="venue"
        period={{
          id: 'p',
          amountMinor: '49900',
          currency: 'COP',
          status: 'pending',
          startsAt: '',
          endsAt: '',
          dueAt: '',
          paidAt: null,
        }}
        refresh={refresh}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('Reportar transferencia o pago por llave'));
  const input = screen.getByLabelText('Referencia bancaria');
  const send = screen.getByText('Enviar reporte al Maestro');
  fireEvent.change(input, { target: { value: '1234567890123456' } });
  fireEvent.click(send);
  expect(reportTransfer).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'ABC123' } });
  fireEvent.click(send);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(reportTransfer).toHaveBeenCalledWith('venue', 'p', 'ABC123');
  expect(await screen.findByText(/Transferencia reportada/)).toBeTruthy();
});

it('exige verificación bancaria antes de aprobar en el panel', async () => {
  const api = vi
    .mocked(requestForCurrentSession)
    .mockResolvedValueOnce([
      {
        id: 'report',
        venue: 'Sede',
        periodStatus: 'failed',
        bankReference: 'ABC123',
        amountMinor: '49900',
        startsAt: '2027-01-01',
      },
    ])
    .mockResolvedValue([]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MasterTransfers />
    </QueryClientProvider>,
  );
  const button = await screen.findByText('Aprobar y aplicar pago');
  fireEvent.click(button);
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(button);
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('/admin/billing/transfers/report/decision', {
      method: 'POST',
      data: { approve: true },
    }),
  );
});
