/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { PlanCatalog, VenueSubscription } from '../../api/subscriptions';

const api = vi.hoisted(() => ({
  fetchPlanCatalog: vi.fn(),
  fetchVenueSubscription: vi.fn(),
  pauseVenueSubscription: vi.fn(),
  resumeVenueSubscription: vi.fn(),
}));

const owner = vi.hoisted(() => ({ useOwnerPlan: vi.fn() }));

vi.mock('../../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/subscriptions')>();
  return { ...actual, ...api };
});
vi.mock('../../dashboard/useOwnerPlan', () => owner);

import { PlansPage } from './PlansPage';

const catalog: PlanCatalog = {
  currency: 'COP',
  plans: [
    {
      id: 'free',
      name: 'Free',
      priceMinor: '0',
      currency: 'COP',
      periodicity: 'monthly',
      benefits: [],
    },
    {
      id: 'basic',
      name: 'Básico',
      priceMinor: '4999000',
      currency: 'COP',
      periodicity: 'monthly',
      benefits: [{ capability: 'plans.promotions', label: 'Promociones' }],
    },
    {
      id: 'premium',
      name: 'Premium',
      priceMinor: '9990000',
      currency: 'COP',
      periodicity: 'yearly',
      benefits: [{ capability: 'plans.reports', label: 'Reportes avanzados' }],
    },
  ],
  checkout: { supported: true, consents: { savedCard: true, autoCharge: true } },
};

const subscription: VenueSubscription = {
  id: 'sub-1',
  planId: 'basic',
  planName: 'Básico',
  status: 'active',
  amountMinor: '4999000',
  currency: 'COP',
  periodicity: 'monthly',
  startedAt: '2026-11-01T12:00:00.000Z',
  currentPeriodStart: '2026-12-01T12:00:00.000Z',
  currentPeriodEnd: '2027-01-01T12:00:00.000Z',
  nextChargeAt: '2027-01-01T12:00:00.000Z',
  pausedAt: null,
  paymentMethod: { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2029 },
  consents: { savedCard: true, autoCharge: true },
  history: [
    {
      id: 'h1',
      type: 'plan_change',
      at: '2026-12-02T12:00:00.000Z',
      fromPlanId: 'free',
      toPlanId: 'basic',
      amountMinor: '4999000',
      currency: 'COP',
    },
  ],
};

function renderPage() {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PlansPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('PlansPage', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    owner.useOwnerPlan.mockReset();
    owner.useOwnerPlan.mockReturnValue({
      establishmentId: 'est-1',
      plan: { id: 'basic', name: 'Básico' },
      capabilities: ['plans.promotions'],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    api.fetchPlanCatalog.mockResolvedValue(catalog);
    api.fetchVenueSubscription.mockResolvedValue(subscription);
  });

  afterEach(cleanup);

  it('muestra plan actual, importe, fechas, tarjeta e historial', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Plan actual' })).toBeTruthy();
    expect((await screen.findAllByText('$ 49.990 / mes')).length).toBeGreaterThan(0);
    expect(screen.getByText('1 de diciembre de 2026 – 1 de enero de 2027')).toBeTruthy();
    expect(screen.getByText('Visa •••• 4242 · vence 08/29')).toBeTruthy();
    expect(screen.getByText('De Free a Básico')).toBeTruthy();
    expect(screen.getByText(/Guardar tarjeta/)).toBeTruthy();
  });

  it('marca el plan actual y deshabilita el pago de los planes sin costo', async () => {
    renderPage();

    expect(await screen.findByText('Es tu plan actual.')).toBeTruthy();
    expect(screen.getByText('Plan sin costo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Elegir este plan' })).toBeTruthy();
  });

  it('pausa la suscripción y ofrece reactivarla', async () => {
    api.pauseVenueSubscription.mockResolvedValue({ ...subscription, status: 'paused' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pausar suscripción' }));

    await waitFor(() => expect(api.pauseVenueSubscription).toHaveBeenCalledWith('est-1'));
    expect(await screen.findByText(/quedó en pausa/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Reactivar suscripción' })).toBeTruthy();
  });

  it('reactiva una suscripción en pausa', async () => {
    api.fetchVenueSubscription.mockResolvedValue({ ...subscription, status: 'paused' });
    api.resumeVenueSubscription.mockResolvedValue({ ...subscription, status: 'active' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Reactivar suscripción' }));

    await waitFor(() => expect(api.resumeVenueSubscription).toHaveBeenCalledWith('est-1'));
    expect(await screen.findByText(/volvió a estar activa/)).toBeTruthy();
  });

  it('no muestra texto técnico del servidor si el catálogo falla con 5xx', async () => {
    api.fetchPlanCatalog.mockRejectedValue(
      new ApiError(500, {
        status: 500,
        code: 'INTERNAL',
        message: 'Internal Server Error',
      }),
    );
    renderPage();

    expect(await screen.findByText(/respondió con un error al leer los planes/)).toBeTruthy();
    expect(screen.queryByText('Internal Server Error')).toBeNull();
  });

  it('no inventa precios si la API todavía no publica el catálogo', async () => {
    api.fetchPlanCatalog.mockRejectedValue(
      new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'sin catálogo' }),
    );
    renderPage();

    expect(await screen.findByText(/todavía no publica el catálogo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Elegir este plan' })).toBeNull();
  });

  it('sigue mostrando el plan activo cuando falta el detalle de la suscripción', async () => {
    api.fetchVenueSubscription.mockRejectedValue(
      new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'sin suscripción' }),
    );
    renderPage();

    expect(await screen.findByText(/todavía no publica el detalle de la suscripción/)).toBeTruthy();
    expect(screen.getAllByText('Básico').length).toBeGreaterThan(0);
  });

  it('abre el checkout del plan elegido cuando la API lo soporta', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Elegir este plan' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Premium' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Continuar al pago' })).toBeTruthy();
  });

  it('explica cuando la API no habilita el checkout', async () => {
    api.fetchPlanCatalog.mockResolvedValue({
      ...catalog,
      checkout: { supported: false, consents: { savedCard: false, autoCharge: false } },
    });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Checkout no disponible' })).toBeTruthy();
  });
});
