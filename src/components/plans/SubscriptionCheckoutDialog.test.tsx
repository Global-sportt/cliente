/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanCatalog, PlanOffer } from '../../api/subscriptions';

const api = vi.hoisted(() => ({ startSubscriptionCheckout: vi.fn() }));

vi.mock('../../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/subscriptions')>();
  return { ...actual, startSubscriptionCheckout: api.startSubscriptionCheckout };
});

import { SubscriptionCheckoutDialog } from './SubscriptionCheckoutDialog';

const plan: PlanOffer = {
  id: 'premium',
  name: 'Premium',
  priceMinor: '9990000',
  currency: 'COP',
  periodicity: 'monthly',
  benefits: [],
};

const catalogWithConsents: PlanCatalog = {
  currency: 'COP',
  plans: [plan],
  checkout: { supported: true, consents: { savedCard: true, autoCharge: true } },
};

const catalogWithoutConsents: PlanCatalog = {
  ...catalogWithConsents,
  checkout: { supported: true, consents: { savedCard: false, autoCharge: false } },
};

const unsupportedCatalog: PlanCatalog = {
  ...catalogWithConsents,
  checkout: { supported: false, consents: { savedCard: false, autoCharge: false } },
};

const subscription = {
  id: 'sub-1',
  planId: 'basic',
  planName: 'Básico',
  status: 'active' as const,
  amountMinor: '4999000',
  currency: 'COP',
  periodicity: 'monthly' as const,
  startedAt: '2026-11-01T12:00:00.000Z',
  currentPeriodStart: '2026-12-01T12:00:00.000Z',
  currentPeriodEnd: '2027-01-01T12:00:00.000Z',
  nextChargeAt: '2027-01-01T12:00:00.000Z',
  pausedAt: null,
  paymentMethod: { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2029 },
  consents: { savedCard: true, autoCharge: true },
  history: [],
};

function renderDialog(catalog: PlanCatalog, overrides: { redirect?: (url: string) => void } = {}) {
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SubscriptionCheckoutDialog
        establishmentId="est-1"
        plan={plan}
        catalog={catalog}
        subscription={subscription}
        onClose={onClose}
        redirect={overrides.redirect}
      />
    </QueryClientProvider>,
  );
  return { onClose };
}

describe('SubscriptionCheckoutDialog', () => {
  beforeEach(() => {
    api.startSubscriptionCheckout.mockReset();
  });

  afterEach(cleanup);

  it('muestra importe, tarjeta enmascarada y consentimientos separados', () => {
    renderDialog(catalogWithConsents);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Premium' })).toBeTruthy();
    expect(screen.getByText('$ 99.900 / mes')).toBeTruthy();
    expect(screen.getByText('Visa •••• 4242 · vence 08/29')).toBeTruthy();

    const saveCard = screen.getByRole('checkbox', { name: /Guardar la tarjeta/ });
    const autoCharge = screen.getByRole('checkbox', { name: /cobro automático/i });
    expect(saveCard).not.toBe(autoCharge);
    expect(screen.getByText(/revocarlo cuando quieras/)).toBeTruthy();
  });

  it('envía solo lo marcado y redirige al checkout hospedado', async () => {
    api.startSubscriptionCheckout.mockResolvedValue({
      checkoutUrl: 'https://pay.example/session/1',
    });
    const redirect = vi.fn();
    renderDialog(catalogWithConsents, { redirect });

    fireEvent.click(screen.getByRole('checkbox', { name: /Guardar la tarjeta/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await waitFor(() => expect(redirect).toHaveBeenCalledWith('https://pay.example/session/1'));
    expect(api.startSubscriptionCheckout).toHaveBeenCalledWith('est-1', {
      planId: 'premium',
      consents: { savedCard: true, autoCharge: false },
    });
  });

  it('no muestra consentimientos que la API no soporta', () => {
    renderDialog(catalogWithoutConsents);

    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText(/no requiere consentimientos adicionales/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuar al pago' })).toBeTruthy();
  });

  it('bloquea el checkout y no captura nada si la API no lo soporta', () => {
    renderDialog(unsupportedCatalog);

    expect(screen.getByText(/todavía no habilitó el checkout/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continuar al pago' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('informa el error de la API sin salir del diálogo', async () => {
    api.startSubscriptionCheckout.mockRejectedValue(new Error('caído'));
    renderDialog(catalogWithConsents, { redirect: vi.fn() });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
