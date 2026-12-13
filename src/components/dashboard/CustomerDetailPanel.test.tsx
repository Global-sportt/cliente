/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Credit } from '../../api/credits';
import { resetPaymentIntents } from '../../credits/creditPaymentIntent';
import { ToastProvider } from '../ToastProvider';
import { CustomerDetailPanel } from './CustomerDetailPanel';

const { registerCreditPayment } = vi.hoisted(() => ({ registerCreditPayment: vi.fn() }));

vi.mock('../../api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/credits')>();
  return { ...actual, registerCreditPayment };
});

function credit(overrides: Partial<Credit> = {}): Credit {
  return {
    id: 'cr-1',
    establishmentId: 'est-1',
    customerId: 'cus-1',
    debtorNationalId: '1020304050',
    customerName: 'Ana Pérez',
    spaceId: 'space-1',
    spaceName: 'Cancha Norte',
    bookingId: 'bk-1',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
    totalMinor: '9000000',
    paidMinor: '3000000',
    balanceMinor: '6000000',
    currency: 'COP',
    status: 'open',
    createdAt: '2026-12-05T12:00:00.000Z',
    closedAt: null,
    payments: [],
    ...overrides,
  };
}

function renderPanel(current: Credit = credit()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const tree = (shown: Credit) => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <CustomerDetailPanel
          establishmentId="est-1"
          credit={shown}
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
  const view = render(tree(current));
  return {
    view,
    showCredit: (next: Credit) => view.rerender(tree(next)),
  };
}

function amountInput(): HTMLInputElement {
  return screen.getByLabelText('Monto (COP)') as HTMLInputElement;
}

function noteInput(): HTMLInputElement {
  return screen.getByLabelText('Nota (opcional)') as HTMLInputElement;
}

function fillPayment(amount: string, note = '') {
  fireEvent.change(amountInput(), { target: { value: amount } });
  if (note) {
    fireEvent.change(noteInput(), { target: { value: note } });
  }
}

function submitPayment(amount?: string) {
  if (amount) fillPayment(amount);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }));
}

afterEach(() => {
  cleanup();
  registerCreditPayment.mockReset();
});

beforeEach(resetPaymentIntents);

describe('idempotencia del abono', () => {
  it('repite la misma clave cuando hay timeout y el panel se desmonta', async () => {
    registerCreditPayment.mockRejectedValueOnce(new Error('timeout'));
    renderPanel(credit());
    submitPayment('50000');
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];
    expect(firstKey).toMatch(/^[0-9a-f-]{36}$/);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((node) => node.textContent?.includes('timeout'))).toBe(true);

    cleanup();
    // El panel vuelve a montarse: la intención pendiente no vive en el estado
    // del componente, así que el reintento reusa la clave original.
    registerCreditPayment.mockResolvedValueOnce(
      credit({ paidMinor: '8000000', balanceMinor: '1000000' }),
    );
    renderPanel(credit());
    submitPayment('50000');
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(registerCreditPayment.mock.calls[1][3]).toBe(firstKey);
  });

  it('no borra el formulario del crédito abierto cuando el éxito de otro llega tarde', async () => {
    let resolveFirst: (value: Credit) => void = () => {};
    registerCreditPayment.mockImplementationOnce(
      () => new Promise<Credit>((resolve) => {
        resolveFirst = resolve;
      }),
    );

    const panel = renderPanel(credit({ id: 'cr-1' }));
    submitPayment('50000');
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));

    panel.showCredit(credit({ id: 'cr-2', customerName: 'Otro cliente' }));
    fireEvent.change(amountInput(), { target: { value: '70000' } });

    await act(async () => {
      resolveFirst(credit({ id: 'cr-1', status: 'closed', paidMinor: '9000000', balanceMinor: '0' }));
    });

    expect(amountInput().value).toBe('70000');
    expect(registerCreditPayment.mock.calls[0][1]).toBe('cr-1');
  });

  it('reintenta el mismo abono con la misma clave y abre una nueva al confirmar', async () => {
    // El primer envío expira sin respuesta: la API pudo registrarlo.
    registerCreditPayment.mockRejectedValueOnce(new Error('timeout'));
    const updated = credit({ paidMinor: '4000000', balanceMinor: '5000000' });
    registerCreditPayment.mockResolvedValue(updated);

    renderPanel();
    submitPayment('30000');

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];
    expect(typeof firstKey).toBe('string');

    // El jugador reintenta sin tocar el formulario: repite la misma intención,
    // así que la API reconoce el abono ya registrado en vez de duplicarlo.
    submitPayment();

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(registerCreditPayment.mock.calls[1][3]).toBe(firstKey);
    expect(registerCreditPayment.mock.calls[1][1]).toBe('cr-1');

    // Confirmado el abono, el siguiente es una intención nueva: otra clave.
    submitPayment('30000');

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(3));
    expect(registerCreditPayment.mock.calls[2][3]).not.toBe(firstKey);
  });

  it('una intención distinta (monto, método o nota) usa una clave nueva', async () => {
    registerCreditPayment.mockRejectedValue(new Error('timeout'));

    renderPanel();
    fillPayment('30000');
    submitPayment();
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];

    fireEvent.change(noteInput(), { target: { value: 'transferencia' } });
    submitPayment();

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(registerCreditPayment.mock.calls[1][3]).not.toBe(firstKey);
  });

  it('cambiar de crédito limpia el formulario y no reutiliza la clave pendiente', async () => {
    registerCreditPayment.mockRejectedValue(new Error('timeout'));

    const panel = renderPanel();
    fillPayment('30000', 'nota del primer crédito');
    submitPayment();
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];
    expect((await screen.findAllByText('timeout')).length).toBeGreaterThan(0);

    // Otro crédito es otra intención: ni el monto, ni la nota, ni el error del
    // anterior pueden sobrevivir al cambio (abonarían al crédito equivocado).
    panel.showCredit(credit({ id: 'credit-2', spaceName: 'Cancha Sur' }));

    expect(amountInput().value).toBe('');
    expect(noteInput().value).toBe('');
    expect(screen.queryAllByText('timeout')).toHaveLength(0);

    fillPayment('30000');
    submitPayment();

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(registerCreditPayment.mock.calls[1][1]).toBe('credit-2');
    expect(registerCreditPayment.mock.calls[1][3]).not.toBe(firstKey);
  });
});
