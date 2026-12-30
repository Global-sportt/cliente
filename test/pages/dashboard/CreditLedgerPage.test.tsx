/** @vitest-environment jsdom */
import {
  credit,
  profiles,
  page,
  makeClosedCredit,
  makeCases,
  makeBlob,
  makeCedulaDelDeudorInput,
  makeCreadoDesdeInput,
  makeCreadoHastaInput,
  makeCedulaDelDeudorInput2,
  makeSessionChangedError,
  makeMontoInput,
  mockPhotoUrl,
  copCurrency,
  usdCredit,
} from './mocks/CreditLedgerPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../src/api/client';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  fetchCredits: vi.fn(),
  fetchCredit: vi.fn(),
  fetchCreditsExport: vi.fn(),
  fetchCustomerProfile: vi.fn(),
  registerCreditPayment: vi.fn(),
  saveBlob: vi.fn(),
  currency: null as string | null,
  detailError: false,
  refetchVenue: vi.fn(),
  permissions: { read: true, manage: true },
}));

vi.mock('../../../src/api/credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/credits')>();
  return {
    ...actual,
    fetchCredits: api.fetchCredits,
    fetchCredit: api.fetchCredit,
    fetchCreditsExport: api.fetchCreditsExport,
    fetchCustomerProfile: api.fetchCustomerProfile,
    registerCreditPayment: api.registerCreditPayment,
  };
});

vi.mock('../../../src/lib/downloadBlob', () => ({ saveBlob: api.saveBlob }));

vi.mock('../../../src/dashboard/useVenueData', () => ({
  useVenueData: () => ({
    establishmentId: initialStateData.estId,
    timeZone: initialStateData.timeZone,
    today: initialStateData.today,
    currency: api.currency,
    detail: { isError: api.detailError, refetch: api.refetchVenue },
  }),
}));

vi.mock('../../../src/components/dashboard/VenueSwitch', () => ({ VenueSwitch: () => null }));

vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'credit:manage' ? api.permissions.manage : api.permissions.read,
  }),
}));

import { ToastProvider } from '../../../src/components/ToastProvider';
import { CreditLedgerPage } from '../../../src/pages/dashboard/CreditLedgerPage';

const openCredit = credit();
const settledCredit = credit(makeClosedCredit());

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={makeCases()}>
        <ToastProvider>
          <CreditLedgerPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree());
  return { rerender: () => view.rerender(tree()) };
}

describe('CreditLedgerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.currency = copCurrency;
    api.detailError = false;
    api.permissions.read = true;
    api.permissions.manage = true;
    api.fetchCredits.mockResolvedValue(page([openCredit, settledCredit]));
    api.fetchCredit.mockImplementation((_establishmentId: string, creditId: string) =>
      Promise.resolve(creditId === settledCredit.id ? settledCredit : openCredit),
    );
    api.fetchCustomerProfile.mockImplementation((_establishmentId: string, customerId: string) =>
      Promise.resolve(profiles[customerId]),
    );
    api.fetchCreditsExport.mockResolvedValue(new Blob(makeBlob()));
    api.registerCreditPayment.mockResolvedValue({
      ...openCredit,
      paidMinor: '40000',
      balanceMinor: '50000',
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('espera la moneda sin presentar el resumen USD como COP', async () => {
    api.currency = null;
    api.fetchCredits.mockResolvedValue(page([usdCredit]));
    const view = renderPage();
    await screen.findByText(usdCredit.customerName!);
    const summary = screen.getByRole('region', { name: 'Resumen de los créditos cargados' });
    expect(within(summary).getByText('Cargando moneda de la sede…')).toBeTruthy();
    expect(within(summary).queryByText('$ 10.000')).toBeNull();
    api.currency = usdCredit.currency;
    view.rerender();
    expect(within(summary).getAllByText('$ 100,00').length).toBeGreaterThan(0);
  });

  it('permite reintentar la ficha cuando falla la carga de moneda', async () => {
    api.currency = null;
    api.detailError = true;
    api.fetchCredits.mockResolvedValue(page([usdCredit]));
    const view = renderPage();
    await screen.findByText('No se pudo cargar la moneda de la sede.');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar moneda de la sede' }));
    expect(api.refetchVenue).toHaveBeenCalledTimes(1);
    api.detailError = false;
    api.currency = usdCredit.currency;
    view.rerender();
    await waitFor(() => expect(screen.queryByText('No se pudo cargar la moneda de la sede.')).toBeNull());
  });

  it('combina cédula y rango al aplicar y limpia vuelve a la sede', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    fireEvent.change(screen.getByLabelText('Cédula del deudor'), makeCedulaDelDeudorInput());
    fireEvent.change(screen.getByLabelText('Creado desde'), makeCreadoDesdeInput());
    fireEvent.change(screen.getByLabelText('Creado hasta'), makeCreadoHastaInput());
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

    fireEvent.change(screen.getByLabelText('Creado desde'), makeCreadoHastaInput());
    fireEvent.change(screen.getByLabelText('Creado hasta'), makeCreadoDesdeInput());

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

    fireEvent.change(screen.getByLabelText('Cédula del deudor'), makeCedulaDelDeudorInput2());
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
      new ApiError(401, makeSessionChangedError()),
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
        { amountMinor: '60000', method: 'cash', note: null },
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

    fireEvent.change(screen.getByLabelText('Monto (COP)'), makeMontoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Registrar abono' }));

    await waitFor(() =>
      expect(api.registerCreditPayment).toHaveBeenCalledWith(
        'est-1',
        'cr-open',
        { amountMinor: '10000', method: 'cash', note: null },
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
      photoUrl: mockPhotoUrl,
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
