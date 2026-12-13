/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { PlanOffer, SubscriptionCheckout } from '../../api/subscriptions';

const api = vi.hoisted(() => ({
  startSubscription: vi.fn(),
  startPendingPayment: vi.fn(),
}));

vi.mock('../../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/subscriptions')>();
  return { ...actual, ...api };
});

import { SubscriptionCheckoutDialog } from './SubscriptionCheckoutDialog';

const plan: PlanOffer = {
  id: 'basic',
  name: 'Básico',
  tier: 1,
  prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
  limits: { spaces: 3, monthlyBookings: 500 },
};

const session: SubscriptionCheckout = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

function renderDialog(overrides: Partial<Parameters<typeof SubscriptionCheckoutDialog>[0]> = {}) {
  const onClose = vi.fn();
  const onVerifying = vi.fn();
  const openCheckout = vi.fn().mockResolvedValue(undefined);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <SubscriptionCheckoutDialog
        establishmentId="est-1"
        plan={plan}
        onClose={onClose}
        onVerifying={onVerifying}
        openCheckout={openCheckout}
        {...overrides}
      />
    </QueryClientProvider>,
  );
  return { onClose, onVerifying, openCheckout };
}

describe('SubscriptionCheckoutDialog', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.startSubscription.mockResolvedValue(session);
    api.startPendingPayment.mockResolvedValue(session);
  });

  afterEach(cleanup);

  it('ofrece las periodicidades que publica la API con su precio', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Mensual');
    expect(dialog.textContent).toContain('Trimestral');
    expect(dialog.textContent).toContain('Anual');
    expect(dialog.textContent).toContain('$ 49.900 / mes');
  });

  it('contrata el plan con la periodicidad elegida y abre el checkout real', async () => {
    const { openCheckout, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('radio', { name: /Anual/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await waitFor(() =>
      expect(api.startSubscription).toHaveBeenCalledWith('est-1', {
        planId: 'basic',
        periodicity: 'yearly',
      }),
    );
    await waitFor(() => expect(openCheckout).toHaveBeenCalledWith(session));
    expect(onVerifying).toHaveBeenCalled();
    // No se declara el cobro: el plan espera la confirmación del proveedor.
    expect(await screen.findByText(/el proveedor confirma el pago/i)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
  });

  it('muestra el error de la API y no abre el checkout si la contratación falla', async () => {
    api.startSubscription.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'SUBSCRIPTION_EXISTS',
        message: 'La sede ya tiene suscripción.',
      }),
    );
    const { openCheckout, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/ya tiene suscripción/i)).toBeTruthy();
    expect(openCheckout).not.toHaveBeenCalled();
    expect(onVerifying).not.toHaveBeenCalled();
  });

  it('no ofrece contratar un plan sin precio publicado', () => {
    renderDialog({ plan: { ...plan, prices: null } });

    expect(screen.getByRole('status').textContent).toContain('no publica precio');
    expect(screen.queryByRole('button', { name: 'Continuar al pago' })).toBeNull();
  });

  it('reabrir el pago vuelve a abrir el checkout del proveedor', async () => {
    const { openCheckout } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledWith('est-1'));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/el proveedor confirma el pago/i)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
  });

  it('avisa si el checkout no se puede abrir sin declarar el cobro', async () => {
    const openCheckout = vi.fn().mockRejectedValue(new Error('ventana bloqueada'));
    renderDialog({ openCheckout });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByText(/No se pudo abrir el checkout/i)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
  });
});
