/** @vitest-environment jsdom */
import {
  promotion,
  mockEstablishmentId,
  makeHttp200Response,
  makeHttp404Response,
  makeInput,
  mockEstablishmentId2,
  makeInput2,
  makePorcentajeDeDescuentoInput,
  makeInput3,
  makeHttp200Response2,
  makeHttp201Response,
  makeInput4,
} from './mocks/OwnerContentSede.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  timeZone: 'America/Bogota' as string | null,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('../../../src/components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../../src/components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: venue.establishmentId,
    pendingEstablishments: false,
    venues: [],
    timeZone: venue.timeZone,
    today: initialStateData.today2,
  }),
}));
vi.mock('../../../src/auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: () => true,
    permissions: {},
    membershipStatus: initialStateData.status,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

import { installTransport } from '../../api/mocks/testTransport.mock';

import { CodigosPage } from '../../../src/pages/dashboard/CodigosPage';
import { PromocionesPage } from '../../../src/pages/dashboard/PromocionesPage';

let transport: ReturnType<typeof installTransport>;

function renderPage(ui: () => ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui()}</MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree());
  return { rerender: () => view.rerender(tree()) };
}

beforeEach(() => {
  venue.establishmentId = mockEstablishmentId;
  venue.timeZone = 'America/Bogota';
  toast.success.mockReset();
  toast.error.mockReset();
  transport = installTransport((config) => {
    const url = config.url ?? '';
    const method = (config.method ?? 'get').toLowerCase();
    if (method === 'get' && url.endsWith('/promotions')) {
      return {
        status: 200,
        data: venue.establishmentId === 'est-1' ? [promotion] : [],
      };
    }
    if (method === 'get' && (url.endsWith('/discount-codes') || url.endsWith('/spaces'))) {
      return makeHttp200Response();
    }
    return makeHttp404Response();
  });
});

afterEach(() => {
  cleanup();
  transport.restore();
});

describe('contenido del dueño: borrador por sede', () => {
  it('descarta el borrador y la edición de promoción al cambiar de sede', async () => {
    const view = renderPage(() => <PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Noche de fútbol' }));
    expect(screen.getByText('Editar promoción')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput());

    venue.establishmentId = mockEstablishmentId2;
    view.rerender();

    await waitFor(() =>
      expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(''),
    );
    expect(screen.getByText('Crear promoción')).toBeTruthy();
    expect(screen.queryByText('Editar promoción')).toBeNull();
  });

  it('descarta el borrador de código al cambiar de sede', async () => {
    const view = renderPage(() => <CodigosPage />);
    const codeInput = (await screen.findByLabelText(/Código promocional/)) as HTMLInputElement;

    fireEvent.change(codeInput, makeInput2());
    fireEvent.change(screen.getByLabelText(/Porcentaje de descuento/), makePorcentajeDeDescuentoInput());

    venue.establishmentId = mockEstablishmentId2;
    view.rerender();

    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Código promocional/) as HTMLInputElement).value,
      ).toBe(''),
    );
    expect(
      (screen.getByLabelText(/Porcentaje de descuento/) as HTMLInputElement).value,
    ).toBe('10');
  });
});

describe('contenido del dueño: zona horaria de la sede', () => {
  it('no guarda una promoción mientras la zona horaria de la sede es provisional', async () => {
    venue.timeZone = null;
    renderPage(() => <PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    const name = screen.getByLabelText(/^Nombre/);
    fireEvent.change(name, makeInput3());

    // El botón queda deshabilitado, pero el formulario puede enviarse con Enter:
    // el guardia vive en el envío, no solo en el botón.
    const publish = screen.getByRole('button', {
      name: 'Publicar promoción',
    }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    fireEvent.submit(name.closest('form')!);

    await waitFor(() =>
      expect(screen.getByText(/Esperando la zona horaria de la sede/)).toBeTruthy(),
    );
    expect(
      transport.requests.filter(({ method }) => (method ?? '').toLowerCase() === 'post'),
    ).toEqual([]);
  });

  it('guarda con la zona real cuando la sede ya la informó', async () => {
    const posts: Array<{ url?: string; data?: unknown }> = [];
    transport.restore();
    transport = installTransport((config) => {
      const url = config.url ?? '';
      const method = (config.method ?? 'get').toLowerCase();
      if (method === 'get' && url.endsWith('/promotions')) {
        return makeHttp200Response2();
      }
      if (method === 'get' && (url.endsWith('/discount-codes') || url.endsWith('/spaces'))) {
        return makeHttp200Response();
      }
      if (method === 'post' && url.endsWith('/promotions')) {
        posts.push({ url, data: config.data });
        return makeHttp201Response();
      }
      return makeHttp404Response();
    });

    renderPage(() => <PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput4());
    fireEvent.submit(screen.getByLabelText(/^Nombre/).closest('form')!);

    await waitFor(() => expect(posts).toHaveLength(1));
    // La vigencia se ancla al día local de la sede (Bogotá, UTC-05), no a UTC:
    // el inicio del 5 y el cierre del día 12 se envían ya convertidos.
    expect(JSON.parse(String(posts[0]?.data))).toMatchObject({
      name: 'Promo con zona',
      startsAt: '2026-12-05T05:00:00.000Z',
      endsAt: '2026-12-13T04:59:59.999Z',
    });
  });
});
