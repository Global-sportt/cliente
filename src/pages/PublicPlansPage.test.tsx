/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { PlanCatalog } from '../api/subscriptions';

const api = vi.hoisted(() => ({ fetchPlanCatalog: vi.fn() }));

vi.mock('../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/subscriptions')>();
  return { ...actual, fetchPlanCatalog: api.fetchPlanCatalog };
});

import { PublicPlansPage } from './PublicPlansPage';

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
      id: 'premium',
      name: 'Premium',
      priceMinor: '9990000',
      currency: 'COP',
      periodicity: 'yearly',
      benefits: [
        { capability: 'plans.promotions', label: 'Promociones ilimitadas' },
        { capability: 'plans.reports', label: 'Reportes avanzados' },
      ],
    },
  ],
  checkout: { supported: false, consents: { savedCard: false, autoCharge: false } },
};

function renderPage() {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PublicPlansPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('PublicPlansPage', () => {
  beforeEach(() => {
    api.fetchPlanCatalog.mockReset();
  });

  afterEach(cleanup);

  it('compara precio, periodicidad y prestaciones del catálogo real', async () => {
    api.fetchPlanCatalog.mockResolvedValue(catalog);
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Elige cómo quieres hacer crecer tu sede' }),
    ).toBeTruthy();
    expect(await screen.findByText('$ 99.900 / año')).toBeTruthy();
    expect(screen.getByText('Gratis')).toBeTruthy();
    expect(screen.getByText('Promociones ilimitadas')).toBeTruthy();
    expect(screen.getByText('Reportes avanzados')).toBeTruthy();
    expect(screen.getByText('Facturación mensual')).toBeTruthy();
    expect(screen.getByText('Facturación anual')).toBeTruthy();
  });

  it('avisa cuando la API todavía no publica el catálogo', async () => {
    api.fetchPlanCatalog.mockRejectedValue(
      new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'sin catálogo' }),
    );
    renderPage();

    expect(await screen.findByText(/todavía no publica el catálogo de planes/)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Catálogo público de planes' })).toBeNull();
  });

  it('explica un error técnico de la API sin mostrar el texto del servidor', async () => {
    api.fetchPlanCatalog.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
    );
    renderPage();

    expect(
      await screen.findByText(/respondió con un error al leer los planes/),
    ).toBeTruthy();
    expect(screen.queryByText('Internal Server Error')).toBeNull();
  });
});
