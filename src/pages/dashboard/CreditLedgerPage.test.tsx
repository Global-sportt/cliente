/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Credit, CreditListPage, CustomerProfile } from '../../api/credits';
import { ApiError } from '../../api/client';

const api = vi.hoisted(() => ({
  fetchCredits: vi.fn(),
  fetchCredit: vi.fn(),
  fetchCreditsExport: vi.fn(),
  fetchCustomerProfile: vi.fn(),
  registerCreditPayment: vi.fn(),
  saveBlob: vi.fn(),
  permissions: { read: true, manage: true },
}));

vi.mock('../../api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/credits')>();
  return {
    ...actual,
    fetchCredits: api.fetchCredits,
    fetchCredit: api.fetchCredit,
    fetchCreditsExport: api.fetchCreditsExport,
    fetchCustomerProfile: api.fetchCustomerProfile,
    registerCreditPayment: api.registerCreditPayment,
  };
});

vi.mock('../../lib/downloadBlob', () => ({ saveBlob: api.saveBlob }));

vi.mock('../../dashboard/useVenueData', () => ({
  useVenueData: () => ({
    establishmentId: 'est-1',
    timeZone: 'America/Bogota',
    today: '2026-12-13',
  }),
}));

vi.mock('../../components/dashboard/VenueSwitch', () => ({ VenueSwitch: () => null }));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'credit:manage' ? api.permissions.manage : api.permissions.read,
  }),
}));

import { ToastProvider } from '../../components/ToastProvider';
import { CreditLedgerPage } from './CreditLedgerPage';

function credit(overrides: Partial<Credit> = {}): Credit {
  return {
    id: 'cr-open',
    establishmentId: 'est-1',
    customerId: 'cus-ana',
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
    payments: [
      {
        id: 'pay-1',
        creditId: 'cr-open',
        amountMinor: '3000000',
        method: 'cash',
        settlesBalance: false,
        note: 'Abono inicial',
        createdAt: '2026-12-04T16:00:00.000Z',
        createdByUserId: 'user-1',
      },
    ],
    ...overrides,
  };
}

const openCredit = credit();
const settledCredit = credit({
  id: 'cr-settled',
  customerId: 'cus-carlos',
  customerName: 'Carlos Ruiz',
  debtorNationalId: '79543210',
  totalMinor: '5000000',
  paidMinor: '5000000',
  balanceMinor: '0',
  status: 'closed',
  closedAt: '2026-12-06T17:00:00.000Z',
  payments: [
    {
      id: 'pay-2',
      creditId: 'cr-settled',
      amountMinor: '5000000',
      method: 'transfer',
      settlesBalance: true,
      note: null,
      createdAt: '2026-12-06T16:00:00.000Z',
      createdByUserId: 'user-1',
    },
  ],
});

const profiles: Record<string, CustomerProfile> = {
  'cus-ana': {
    id: 'cus-ana',
    displayName: 'Ana Pérez',
    email: 'ana@example.test',
    phone: null,
    nationalId: '1020304050',
    birthDate: '1990-04-18',
    photoUrl: null,
  },
  'cus-carlos': {
    id: 'cus-carlos',
    displayName: 'Carlos Ruiz',
    email: 'carlos@example.test',
    phone: null,
    nationalId: '79543210',
    birthDate: null,
    photoUrl: null,
  },
};

function page(items: Credit[], overrides: Partial<CreditListPage> = {}): CreditListPage {
  return { items, nextCursor: null, hasMore: false, summary: {
    totalMinor: '0',
    paidMinor: '0',
    balanceMinor: '0',
    count: items.length,
    openCount: items.length,
    closedCount: 0,
  }, ...overrides };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/cartera']}>
        <ToastProvider>
          <CreditLedgerPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CreditLedgerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.permissions.read = true;
    api.permissions.manage = true;
    api.fetchCredits.mockResolvedValue(page([openCredit, settledCredit]));
    api.fetchCredit.mockImplementation((_establishmentId: string, creditId: string) =>
      Promise.resolve(creditId === settledCredit.id ? settledCredit : openCredit),
    );
    api.fetchCustomerProfile.mockImplementation((_establishmentId: string, customerId: string) =>
      Promise.resolve(profiles[customerId]),
    );
    api.fetchCreditsExport.mockResolvedValue(new Blob(['xlsx']));
    api.registerCreditPayment.mockResolvedValue({
      ...openCredit,
      paidMinor: '4000000',
      balanceMinor: '5000000',
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('combina cédula y rango al aplicar y limpia vuelve a la sede', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    fireEvent.change(screen.getByLabelText('Cédula del deudor'), {
      target: { value: 'CC 1.020' },
    });
    fireEvent.change(screen.getByLabelText('Creado desde'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.change(screen.getByLabelText('Creado hasta'), {
      target: { value: '2026-12-31' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }));

    await waitFor(() =>
      expect(api.fetchCredits).toHaveBeenLastCalledWith(
        'est-1',
        expect.objectContaining({
          nationalId: '1020',
          createdFrom: '2026-12-01',
          createdTo: '2026-12-31',
          status: undefined,
        }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));

    await waitFor(() =>
      expect(api.fetchCredits).toHaveBeenLastCalledWith(
        'est-1',
        expect.objectContaining({
          nationalId: undefined,
          createdFrom: undefined,
          createdTo: undefined,
        }),
      ),
    );
    expect((screen.getByLabelText('Cédula del deudor') as HTMLInputElement).value).toBe('');
  });

  it('no consulta con un rango invertido y avisa en el formulario', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');
    const calls = api.fetchCredits.mock.calls.length;

    fireEvent.change(screen.getByLabelText('Creado desde'), {
      target: { value: '2026-12-31' },
    });
    fireEvent.change(screen.getByLabelText('Creado hasta'), {
      target: { value: '2026-12-01' },
    });

    expect(screen.getByRole('alert').textContent).toContain(
      'La fecha inicial no puede ser posterior a la final.',
    );
    expect(
      (screen.getByRole('button', { name: 'Aplicar filtros' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(api.fetchCredits).toHaveBeenCalledTimes(calls);
  });

  it('descarga el XLSX del filtro desde la API, no desde la página visible', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    fireEvent.change(screen.getByLabelText('Cédula del deudor'), {
      target: { value: '1020' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
    await waitFor(() =>
      expect(api.fetchCredits).toHaveBeenLastCalledWith(
        'est-1',
        expect.objectContaining({ nationalId: '1020' }),
      ),
    );

    await screen.findByText('Ana Pérez');
    fireEvent.click(screen.getByRole('button', { name: 'Descargar XLSX del filtro' }));

    await waitFor(() => expect(api.saveBlob).toHaveBeenCalledTimes(1));
    expect(api.fetchCreditsExport).toHaveBeenCalledWith(
      'est-1',
      expect.objectContaining({ nationalId: '1020' }),
    );
    const [blob, fileName] = api.saveBlob.mock.calls[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(fileName).toMatch(/^creditos-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it('no guarda el XLSX si la sesión se cerró mientras la API lo armaba', async () => {
    api.fetchCreditsExport.mockRejectedValue(
      new ApiError(401, {
        status: 401,
        code: 'SESSION_CHANGED',
        message: 'La sesión cambió durante la solicitud.',
      }),
    );
    renderPage();
    await screen.findByText('Ana Pérez');

    fireEvent.click(screen.getByRole('button', { name: 'Descargar XLSX del filtro' }));

    await waitFor(() => expect(api.fetchCreditsExport).toHaveBeenCalledTimes(1));
    expect(api.saveBlob).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('sesión');
  });

  it('solo permite cerrar con el abono que salda el saldo', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalle del crédito de Ana Pérez' }),
    );

    expect(
      await screen.findByText(/Solo podrás cerrar el crédito cuando el saldo llegue a cero/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /cerrar crédito/i })).toBeNull();

    // Abonar el saldo completo es la acción de cierre: la API cierra en la
    // misma transacción y no existe un endpoint de cierre aparte.
    api.registerCreditPayment.mockResolvedValue(settledCredit);
    fireEvent.click(screen.getByRole('button', { name: /Abonar saldo total/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }));

    await waitFor(() =>
      expect(api.registerCreditPayment).toHaveBeenCalledWith(
        'est-1',
        'cr-open',
        { amountMinor: '6000000', method: 'cash', note: null },
        expect.any(String),
      ),
    );
    expect(await screen.findByText('Crédito cerrado')).toBeTruthy();
  });

  it('muestra el crédito saldado como pagado y sin acciones de abono', async () => {
    renderPage();
    await screen.findByText('Carlos Ruiz');
    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalle del crédito de Carlos Ruiz' }),
    );

    expect(await screen.findByText('Pagado')).toBeTruthy();
    const panel = (await screen.findByRole('heading', { name: /Crédito de Carlos Ruiz/ })).closest(
      'section',
    )!;
    expect(screen.queryByRole('heading', { name: 'Registrar abono' })).toBeNull();
    await waitFor(() => expect(panel.textContent).toContain('No admite nuevos abonos'));
  });

  it('registra un abono parcial con el monto en unidades menores', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');
    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalle del crédito de Ana Pérez' }),
    );
    await screen.findByRole('heading', { name: 'Registrar abono' });

    fireEvent.change(screen.getByLabelText('Monto (COP)'), { target: { value: '10000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }));

    await waitFor(() =>
      expect(api.registerCreditPayment).toHaveBeenCalledWith(
        'est-1',
        'cr-open',
        { amountMinor: '1000000', method: 'cash', note: null },
        expect.any(String),
      ),
    );
  });

  it('muestra la edad cumplida o sin registrar en la ficha del cliente', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');
    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalle del crédito de Ana Pérez' }),
    );

    const anaCard = (await screen.findByRole('heading', { name: 'Ficha del cliente' })).closest(
      'article',
    )!;
    expect(await within(anaCard).findByText(/^\d+ años$/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalle del crédito de Carlos Ruiz' }),
    );

    await screen.findByRole('heading', { name: 'Ficha del cliente' });
    const carlosCard = screen.getByRole('heading', { name: 'Ficha del cliente' }).closest(
      'article',
    )!;
    expect((await within(carlosCard).findAllByText('Sin registrar')).length).toBeGreaterThan(0);
  });

  it('muestra la foto del listado y no permite editarla desde la sede', async () => {
    api.fetchCustomerProfile.mockResolvedValueOnce({
      ...profiles['cus-ana'],
      photoUrl: 'https://cdn.example.test/ana.jpg',
    });

    renderPage();
    await screen.findByText('Ana Pérez');
    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalle del crédito de Ana Pérez' }),
    );
    await screen.findByRole('heading', { name: 'Ficha del cliente' });

    expect(
      (await screen.findByAltText('Foto de Ana Pérez')).getAttribute('src'),
    ).toBe('https://cdn.example.test/ana.jpg');
    // La foto (mtuf) y la edad las edita el cliente en su perfil, no el operador.
    expect(screen.queryByLabelText('Seleccionar foto del cliente')).toBeNull();
    expect(screen.queryByRole('button', { name: /Subir foto|Reemplazar foto/ })).toBeNull();
    expect(
      screen.getByText(/La foto y los datos personales los administra el cliente/),
    ).toBeTruthy();
  });

  it('sin credit:read no consulta la cartera', async () => {
    api.permissions.read = false;
    renderPage();

    expect(
      screen.getByText('Tu grupo no tiene acceso a la cartera de créditos de esta sede.'),
    ).toBeTruthy();
    expect(api.fetchCredits).not.toHaveBeenCalled();
  });
});
