/** @vitest-environment jsdom */
import {
  makePendingMockedResponse,
  makePendingId,
  makeInput,
  makeInput2,
  makeMockedResponse,
} from './mocks/Transfers.mock';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { requestForCurrentSession } from '../../../src/api/client';
import { reportTransfer } from '../../../src/api/subscriptions';
import { MasterTransfers, ReportTransfer } from '../../../src/pages/dashboard/Transfers';

vi.mock('../../../src/api/client', () => ({ requestForCurrentSession: vi.fn() }));
vi.mock('../../../src/api/subscriptions', () => ({ reportTransfer: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('el reporte solo envía período y referencia, sin permitir importes ni tarjetas', async () => {
  const refresh = vi.fn();
  vi.mocked(reportTransfer).mockResolvedValue(makePendingMockedResponse());
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportTransfer
        venue="venue"
        period={makePendingId()}
        refresh={refresh}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('Reportar transferencia o pago por llave'));
  const input = screen.getByLabelText('Referencia bancaria');
  const send = screen.getByText('Enviar reporte al Maestro');
  fireEvent.change(input, makeInput());
  fireEvent.click(send);
  expect(reportTransfer).not.toHaveBeenCalled();
  fireEvent.change(input, makeInput2());
  fireEvent.click(send);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(reportTransfer).toHaveBeenCalledWith('venue', 'p', 'ABC123');
  expect(await screen.findByText(/Transferencia reportada/)).toBeTruthy();
});

it('exige verificación bancaria antes de aprobar en el panel', async () => {
  const api = vi
    .mocked(requestForCurrentSession)
    .mockResolvedValueOnce(makeMockedResponse())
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
