/** @vitest-environment jsdom */
import {
  makeCases,
  makeMyEstablishmentsResponse,
  makeMyEstablishmentsResponse2,
  makeMyEstablishmentsResponse3,
  makeInternalError,
} from './mocks/PanelPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { makePanelUser } = await vi.hoisted(() => import('../auth/mocks/users.mock'));

const api = vi.hoisted(() => ({ fetchMyEstablishments: vi.fn() }));

vi.mock('../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/establishments')>();
  return { ...actual, fetchMyEstablishments: api.fetchMyEstablishments };
});
vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ user: makePanelUser() }),
}));

import { ApiError } from '../../src/api/client';
import { PanelPage } from '../../src/pages/PanelPage';

afterEach(cleanup);

function renderPage() {
  render(
    <MemoryRouter initialEntries={makeCases()}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Routes>
          <Route path="/panel" element={<PanelPage />} />
          <Route path="/panel/:id/espacios" element={<p>espacios de la sede</p>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('PanelPage', () => {
  beforeEach(() => {
    api.fetchMyEstablishments.mockReset();
  });

  it('con una sola sede activa entra directo a sus espacios', async () => {
    api.fetchMyEstablishments.mockResolvedValue(makeMyEstablishmentsResponse());

    renderPage();

    expect(await screen.findByText('espacios de la sede')).toBeTruthy();
  });

  it('con varias sedes deja elegir y lista las inactivas', async () => {
    api.fetchMyEstablishments.mockResolvedValue(makeMyEstablishmentsResponse2());

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Elige una sede' })).toBeTruthy();
    expect(screen.getByText('Sede e1')).toBeTruthy();
    expect(screen.getByText('Dueño')).toBeTruthy();
    expect(screen.getByText('Staff')).toBeTruthy();
    expect(screen.getByText('Membresías sin activar')).toBeTruthy();
    expect(screen.getByText('Invitada')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Gestionar espacios' })).toHaveLength(2);
  });

  it('sin sedes activas explica el siguiente paso', async () => {
    api.fetchMyEstablishments.mockResolvedValue(makeMyEstablishmentsResponse3());

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Tu cuenta todavía no tiene una sede asignada' }),
    ).toBeTruthy();
    expect(screen.getByText('Membresías sin activar')).toBeTruthy();
  });

  it('muestra el error y permite reintentar', async () => {
    const failure = new ApiError(500, makeInternalError());
    api.fetchMyEstablishments
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure)
      .mockResolvedValue(makeMyEstablishmentsResponse());

    renderPage();

    expect(await screen.findByText('No pudimos cargar tus sedes', {}, { timeout: 4000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(screen.getByText('espacios de la sede')).toBeTruthy());
  });
});
