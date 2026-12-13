/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { PlanCatalog } from '../api/subscriptions';

const api = vi.hoisted(() => ({ fetchPlanCatalog: vi.fn() }));
const auth = vi.hoisted(() => ({ useAuth: vi.fn() }));

vi.mock('../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/subscriptions')>();
  return { ...actual, fetchPlanCatalog: api.fetchPlanCatalog };
});
vi.mock('../auth/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth/AuthProvider')>();
  return { ...actual, useAuth: auth.useAuth };
});

import { PublicPlansPage } from './PublicPlansPage';

const catalog: PlanCatalog = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    { id: 'free', name: 'Gratuito', tier: 0, prices: null, limits: { spaces: 1, monthlyBookings: 50 } },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
      limits: { spaces: 3, monthlyBookings: 500 },
    },
  ],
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
    auth.useAuth.mockReset();
  });

  afterEach(cleanup);

  it('no pide el catálogo sin sesión y remite al acceso', async () => {
    auth.useAuth.mockReturnValue({ status: 'anonymous', user: null });
    renderPage();

    expect(await screen.findByText(/Inicia sesión para ver los precios/)).toBeTruthy();
    expect(api.fetchPlanCatalog).not.toHaveBeenCalled();
    expect(screen.queryByText('Básico')).toBeNull();
  });

  it('muestra el catálogo real cuando hay sesión', async () => {
    auth.useAuth.mockReturnValue({ status: 'authenticated', user: { id: 'u1' } });
    api.fetchPlanCatalog.mockResolvedValue(catalog);
    renderPage();

    expect(await screen.findByText('Básico')).toBeTruthy();
    expect(screen.getByText('$ 49.900 / mes')).toBeTruthy();
    expect(screen.getByText('3 canchas')).toBeTruthy();
    expect(api.fetchPlanCatalog).toHaveBeenCalledTimes(1);
  });

  it('no filtra el texto técnico del gateway si el catálogo falla con 5xx', async () => {
    auth.useAuth.mockReturnValue({ status: 'authenticated', user: { id: 'u1' } });
    api.fetchPlanCatalog.mockRejectedValue(
      new ApiError(502, { status: 502, code: 'BAD_GATEWAY', message: 'Internal Server Error' }),
    );
    renderPage();

    expect(await screen.findByText(/respondió con un error al leer los planes/)).toBeTruthy();
    expect(screen.queryByText('Internal Server Error')).toBeNull();
  });
});
