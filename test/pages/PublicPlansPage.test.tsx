/** @vitest-environment jsdom */
import { catalog, makeBadGatewayError, makeNotFoundError } from './mocks/PublicPlansPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';

const api = vi.hoisted(() => ({ fetchPublicPlanCatalog: vi.fn() }));

vi.mock('../../src/api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/subscriptions')>();
  return { ...actual, fetchPublicPlanCatalog: api.fetchPublicPlanCatalog };
});

import { PublicPlansPage } from '../../src/pages/PublicPlansPage';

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
    api.fetchPublicPlanCatalog.mockReset();
  });

  afterEach(cleanup);

  it('pide el catálogo público sin sesión y lo pinta', async () => {
    api.fetchPublicPlanCatalog.mockResolvedValue(catalog);
    renderPage();

    expect(await screen.findByText('Básico')).toBeTruthy();
    expect(api.fetchPublicPlanCatalog).toHaveBeenCalledTimes(1);
    expect(screen.getByText('$ 49.900 / mes')).toBeTruthy();
    expect(
      screen.getByText('Crear competencias, inscripciones y tablas de posiciones'),
    ).toBeTruthy();
    expect(screen.queryByText(/Inicia sesión para ver los precios/)).toBeNull();
  });

  it('publica el plan Free sin cobro y no inventa límites', async () => {
    api.fetchPublicPlanCatalog.mockResolvedValue(catalog);
    renderPage();

    const freeCard = (await screen.findByText('Gratuito')).closest('.plan-card') as HTMLElement;
    expect(within(freeCard).getByText('Gratis')).toBeTruthy();
    expect(within(freeCard).getByText('Sin cobro')).toBeTruthy();
    expect(screen.queryByText(/canchas/)).toBeNull();
  });

  it('lleva el CTA al alta de establecimiento', async () => {
    api.fetchPublicPlanCatalog.mockResolvedValue(catalog);
    renderPage();

    const links = await screen.findAllByRole('link', { name: /Crear (mi )?establecimiento/ });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.getAttribute('href')).toBe('/crear-establecimiento');
    }
  });

  it('no filtra el texto técnico del gateway si el catálogo falla con 5xx', async () => {
    api.fetchPublicPlanCatalog.mockRejectedValue(
      new ApiError(502, makeBadGatewayError()),
    );
    renderPage();

    expect(await screen.findByText(/respondió con un error al leer los planes/)).toBeTruthy();
    expect(screen.queryByText('Internal Server Error')).toBeNull();
  });

  it('dice que el endpoint todavía no existe sin inventar catálogo', async () => {
    api.fetchPublicPlanCatalog.mockRejectedValue(
      new ApiError(404, makeNotFoundError()),
    );
    renderPage();

    expect(await screen.findByText(/todavía no publica el catálogo/)).toBeTruthy();
    expect(screen.queryByText('Básico')).toBeNull();
  });
});
