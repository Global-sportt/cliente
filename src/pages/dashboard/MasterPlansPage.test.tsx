/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const master = vi.hoisted(() => ({
  isMaster: true,
  checking: false,
  users: [],
  error: null as unknown,
  denied: false,
}));
const api = vi.hoisted(() => ({
  fetchAdminPlans: vi.fn(),
  fetchAdminPlan: vi.fn(),
  fetchAdminPlanCapabilities: vi.fn(),
  createAdminPlan: vi.fn(),
}));

vi.mock('../../dashboard/useMasterAccess', () => ({ useMasterAccess: () => master }));
vi.mock('../../api/adminPlans', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/adminPlans')>();
  return { ...actual, ...api };
});

import { MasterPlansPage } from './MasterPlansPage';

afterEach(cleanup);

const plans = [
  {
    id: 'basic',
    name: 'Básico',
    benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
  },
];

const capabilities = [
  {
    code: 'eventos.gestionar',
    name: 'Eventos deportivos',
    description: 'Crear competencias',
  },
  {
    code: 'noticias.crear',
    name: 'Noticias',
    description: 'Publicar noticias',
  },
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/admin/planes']}>
        <MasterPlansPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MasterPlansPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    master.isMaster = true;
    master.checking = false;
    master.error = null;
    master.denied = false;
    api.fetchAdminPlans.mockResolvedValue(plans);
    api.fetchAdminPlan.mockResolvedValue(plans[0]);
    api.fetchAdminPlanCapabilities.mockResolvedValue(capabilities);
    api.createAdminPlan.mockResolvedValue({
      id: 'plan-competencias',
      name: 'Plan competencias',
      benefits: [{ capability: 'noticias.crear', label: 'Publicar noticias' }],
    });
  });

  it('niega el alta a quien no es maestro', () => {
    master.isMaster = false;
    master.denied = true;
    renderPage();

    expect(screen.getByText('Tu cuenta no tiene permiso de maestro.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Crear plan' })).toBeNull();
  });

  it('carga el detalle del plan con sus beneficios', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Básico/ }));

    await waitFor(() => expect(api.fetchAdminPlan).toHaveBeenCalledWith('basic'));
    expect(await screen.findByText('Competencias')).toBeTruthy();
  });

  it('crea un plan con nombre y beneficio', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'Crear plan' });
    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Plan competencias' },
    });
    fireEvent.change(screen.getByLabelText('Capacidad'), {
      target: { value: 'noticias.crear' },
    });
    fireEvent.change(screen.getByLabelText('Texto visible'), {
      target: { value: 'Publicar noticias' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear plan' }));

    await waitFor(() =>
      expect(api.createAdminPlan).toHaveBeenCalledWith({
        name: 'Plan competencias',
        benefits: [{ capability: 'noticias.crear', label: 'Publicar noticias' }],
      }),
    );
    expect(await screen.findByText('Plan Plan competencias creado.')).toBeTruthy();
  });

  it('valida el nombre antes de enviar', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'Crear plan' });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'ab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear plan' }));

    expect(await screen.findByText('El nombre debe tener entre 3 y 80 caracteres.')).toBeTruthy();
    expect(api.createAdminPlan).not.toHaveBeenCalled();
  });
});
