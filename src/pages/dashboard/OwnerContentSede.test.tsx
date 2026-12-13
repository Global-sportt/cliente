/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const venue = vi.hoisted(() => ({
  establishmentId: 'est-1' as string | null,
  timeZone: 'America/Bogota' as string | null,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: venue.establishmentId,
    pendingEstablishments: false,
    venues: [],
    timeZone: venue.timeZone,
    today: '2026-12-05',
  }),
}));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: () => true,
    permissions: {},
    membershipStatus: 'active',
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

import { installTransport } from '../../api/testTransport';
import type { Promotion } from '../../api/discounts';
import { CodigosPage } from './CodigosPage';
import { PromocionesPage } from './PromocionesPage';

const promotion: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos después de las 8',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-20T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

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
  venue.establishmentId = 'est-1';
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
      return { status: 200, data: [] };
    }
    return { status: 404, data: {} };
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

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Borrador de la sede uno' },
    });

    venue.establishmentId = 'est-2';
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

    fireEvent.change(codeInput, { target: { value: 'SEDEUNO10' } });
    fireEvent.change(screen.getByLabelText(/Porcentaje de descuento/), {
      target: { value: '25' },
    });

    venue.establishmentId = 'est-2';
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
    fireEvent.change(name, { target: { value: 'Promo sin zona' } });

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
        return { status: 200, data: [promotion] };
      }
      if (method === 'get' && (url.endsWith('/discount-codes') || url.endsWith('/spaces'))) {
        return { status: 200, data: [] };
      }
      if (method === 'post' && url.endsWith('/promotions')) {
        posts.push({ url, data: config.data });
        return { status: 201, data: { ...promotion, id: 'promo-2' } };
      }
      return { status: 404, data: {} };
    });

    renderPage(() => <PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Promo con zona' },
    });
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
