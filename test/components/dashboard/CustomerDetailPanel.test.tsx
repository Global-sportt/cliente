/** @vitest-environment jsdom */
import {
  sampleData,
  credit,
  mockEstablishmentId,
  makeCredit,
  makeCredit2,
  makeCredit3,
  makeInput,
  makeClosedCredit,
  makeCredit4,
  makeInput2,
  makeCredit5,
} from './mocks/CustomerDetailPanel.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Credit } from '../../../src/api/credits';
import { resetPaymentIntents } from '../../../src/credits/creditPaymentIntent';
import { ToastProvider } from '../../../src/components/ToastProvider';
import { CustomerDetailPanel } from '../../../src/components/dashboard/CustomerDetailPanel';

const { registerCreditPayment } = vi.hoisted(() => ({ registerCreditPayment: vi.fn() }));

vi.mock('../../../src/api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/credits')>();
  return { ...actual, registerCreditPayment };
});

function renderPanel(current: Credit = credit()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const tree = (shown: Credit) => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <CustomerDetailPanel
          establishmentId={mockEstablishmentId}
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
    submitPayment(sampleData.submitPaymentInput);
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];
    expect(firstKey).toMatch(/^[0-9a-f-]{36}$/);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((node) => node.textContent?.includes('timeout'))).toBe(true);

    cleanup();
    // El panel vuelve a montarse: la intención pendiente no vive en el estado
    // del componente, así que el reintento reusa la clave original.
    registerCreditPayment.mockResolvedValueOnce(
      credit(makeCredit()),
    );
    renderPanel(credit());
    submitPayment(sampleData.submitPaymentInput);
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

    const panel = renderPanel(credit(makeCredit2()));
    submitPayment(sampleData.submitPaymentInput);
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));

    panel.showCredit(credit(makeCredit3()));
    fireEvent.change(amountInput(), makeInput());

    await act(async () => {
      resolveFirst(credit(makeClosedCredit()));
    });

    expect(amountInput().value).toBe('70000');
    expect(registerCreditPayment.mock.calls[0][1]).toBe('cr-1');
  });

  it('reintenta el mismo abono con la misma clave y abre una nueva al confirmar', async () => {
    // El primer envío expira sin respuesta: la API pudo registrarlo.
    registerCreditPayment.mockRejectedValueOnce(new Error('timeout'));
    const updated = credit(makeCredit4());
    registerCreditPayment.mockResolvedValue(updated);

    renderPanel();
    submitPayment(sampleData.submitPaymentInput2);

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
    submitPayment(sampleData.submitPaymentInput2);

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(3));
    expect(registerCreditPayment.mock.calls[2][3]).not.toBe(firstKey);
  });

  it('una intención distinta (monto, método o nota) usa una clave nueva', async () => {
    registerCreditPayment.mockRejectedValue(new Error('timeout'));

    renderPanel();
    fillPayment(sampleData.submitPaymentInput2);
    submitPayment();
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];

    fireEvent.change(noteInput(), makeInput2());
    submitPayment();

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(registerCreditPayment.mock.calls[1][3]).not.toBe(firstKey);
  });

  it('cambiar de crédito limpia el formulario y no reutiliza la clave pendiente', async () => {
    registerCreditPayment.mockRejectedValue(new Error('timeout'));

    const panel = renderPanel();
    fillPayment(sampleData.submitPaymentInput2, sampleData.notaDelPrimerCredito);
    submitPayment();
    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(1));
    const firstKey = registerCreditPayment.mock.calls[0][3];
    expect((await screen.findAllByText('timeout')).length).toBeGreaterThan(0);

    // Otro crédito es otra intención: ni el monto, ni la nota, ni el error del
    // anterior pueden sobrevivir al cambio (abonarían al crédito equivocado).
    panel.showCredit(credit(makeCredit5()));

    expect(amountInput().value).toBe('');
    expect(noteInput().value).toBe('');
    expect(screen.queryAllByText('timeout')).toHaveLength(0);

    fillPayment(sampleData.submitPaymentInput2);
    submitPayment();

    await waitFor(() => expect(registerCreditPayment).toHaveBeenCalledTimes(2));
    expect(registerCreditPayment.mock.calls[1][1]).toBe('credit-2');
    expect(registerCreditPayment.mock.calls[1][3]).not.toBe(firstKey);
  });
});
