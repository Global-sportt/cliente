/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Credit } from '../../api/credits';

const api = vi.hoisted(() => ({ registerCreditPayment: vi.fn() }));

vi.mock('../../api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/credits')>();
  return { ...actual, registerCreditPayment: api.registerCreditPayment };
});

import { CustomerDetailPanel } from './CustomerDetailPanel';
import { ToastProvider } from '../ToastProvider';

function credit(overrides: Partial<Credit> = {}): Credit {
  return {
    id: 'credit-1',
    establishmentId: 'est-1',
    customerId: 'customer-1',
    debtorNationalId: '1020304050',
    customerName: 'Ana Pérez',
    spaceId: 'space-1',
    spaceName: 'Cancha Norte',
    bookingId: 'booking-1',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
    totalMinor: '4500000',
    paidMinor: '0',
    balanceMinor: '4500000',
    currency: 'COP',
    status: 'open',
    createdAt: '2026-12-05T18:00:00.000Z',
    closedAt: null,
    payments: [],
    ...overrides,
  };
}

function renderPanel(initial: Credit = credit()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const panel = (current: Credit) => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <CustomerDetailPanel
          establishmentId="est-1"
          credit={current}
          timeZone="America/Bogota"
          profile={undefined}
          profileLoading={false}
          profileError={null}
          canManage
          onRetryProfile={() => {}}
          onClose={() => {}}
        />
      </ToastProvider>
    </QueryClientProvider>
  );
  const utils = render(panel(initial));
  return {
    ...utils,
    rerenderCredit: (next: Credit) => utils.rerender(panel(next)),
  };
}

function fillPayment(amount: string, note = '') {
  fireEvent.change(screen.getByLabelText('Monto (COP)'), {
    target: { value: amount },
  });
  if (note) {
    fireEvent.change(screen.getByLabelText('Nota (opcional)'), {
      target: { value: note },
    });
  }
}

function submitPayment() {
  fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }));
}

afterEach(cleanup);

beforeEach(() => {
  api.registerCreditPayment.mockReset();
});

describe('CustomerDetailPanel · abonos', () => {
  it('reintenta el mismo abono con la misma clave para no duplicar el cobro', async () => {
    // El primer envío expira sin respuesta: la API pudo registrarlo.
    api.registerCreditPayment.mockRejectedValueOnce(new Error('timeout'));
    const updated = credit({ paidMinor: '3000000', balanceMinor: '1500000' });
    api.registerCreditPayment.mockResolvedValue(updated);

    renderPanel();
    fillPayment('30000');
    submitPayment();

    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = api.registerCreditPayment.mock.calls[0]?.[3];
    expect(typeof firstKey).toBe('string');

    // El jugador reintenta sin tocar el formulario: repite la misma intención,
    // así que la API reconoce el abono ya registrado en vez de duplicarlo.
    submitPayment();

    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(api.registerCreditPayment.mock.calls[1]?.[3]).toBe(firstKey);
    expect(api.registerCreditPayment.mock.calls[1]?.[1]).toBe('credit-1');

    // Confirmado el abono, el siguiente es una intención nueva: otra clave.
    fillPayment('30000');
    submitPayment();

    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(3));
    expect(api.registerCreditPayment.mock.calls[2]?.[3]).not.toBe(firstKey);
  });

  it('una intención distinta (monto, método o nota) usa una clave nueva', async () => {
    api.registerCreditPayment.mockRejectedValue(new Error('timeout'));

    renderPanel();
    fillPayment('30000');
    submitPayment();
    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = api.registerCreditPayment.mock.calls[0]?.[3];

    fireEvent.change(screen.getByLabelText('Nota (opcional)'), {
      target: { value: 'transferencia' },
    });
    submitPayment();

    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(api.registerCreditPayment.mock.calls[1]?.[3]).not.toBe(firstKey);
  });

  it('cambiar de crédito limpia el formulario y la clave pendiente', async () => {
    api.registerCreditPayment.mockRejectedValue(new Error('timeout'));

    const { rerenderCredit } = renderPanel();
    fillPayment('30000', 'nota del primer crédito');
    submitPayment();
    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = api.registerCreditPayment.mock.calls[0]?.[3];
    expect((await screen.findAllByText('timeout')).length).toBeGreaterThan(0);

    // Otro crédito es otra intención: ni el monto, ni la nota, ni el error, ni
    // la clave pendiente pueden sobrevivir al cambio.
    rerenderCredit(credit({ id: 'credit-2', spaceName: 'Cancha Sur' }));

    expect(
      (screen.getByLabelText('Monto (COP)') as HTMLInputElement).value,
    ).toBe('');
    expect(
      (screen.getByLabelText('Nota (opcional)') as HTMLInputElement).value,
    ).toBe('');
    expect(screen.queryAllByText('timeout')).toHaveLength(0);

    fillPayment('30000');
    submitPayment();

    await waitFor(() => expect(api.registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(api.registerCreditPayment.mock.calls[1]?.[1]).toBe('credit-2');
    expect(api.registerCreditPayment.mock.calls[1]?.[3]).not.toBe(firstKey);
  });
});
