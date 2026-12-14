/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

/** Claves denegadas por prueba; el resto sale del fixture del dueño. */
const denied = vi.hoisted(() => new Set<string>());

vi.mock('../../components/dashboard/VenueSwitch', () => ({
  VenueSwitch: () => null,
}));
vi.mock('../../components/ToastProvider', () => ({
  useToast: () => toast,
}));
vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => ({
    establishmentId: 'est-1',
    pendingEstablishments: false,
    venues: [],
    timeZone: 'America/Bogota',
    today: '2026-12-05',
  }),
}));
vi.mock('../../auth/useCapabilities', () => ({
  useCapabilities: () => ({
    context: null,
    snapshot: null,
    capabilities: [],
    hasCapability: () => true,
    requireCapability: () => true,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) => !denied.has(code),
    permissions: {},
    membershipStatus: 'active',
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    snapshot: null,
  }),
}));

import { installTransport, type TransportReply } from '../../api/testTransport';
import type { DiscountCode, Promotion } from '../../api/discounts';
import type { NewsItem } from '../../api/news';
import { CodigosPage } from './CodigosPage';
import { NoticiasPage } from './NoticiasPage';
import { PromocionesPage } from './PromocionesPage';

let transport: ReturnType<typeof installTransport>;

function renderWithRouter(
  ui: ReactElement,
  options?: { initialEntries?: string[] },
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={options?.initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const promotionBase: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos después de las 8',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-20T04:59:59.999Z',
  space: { id: 'space-1', name: 'Cancha Norte', slug: 'norte' },
  discountCode: {
    id: 'code-1',
    code: 'VERANO10',
    percentage: 10,
    active: true,
    usedAt: null,
  },
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const promotionWithoutCode: Promotion = {
  ...promotionBase,
  id: 'promo-2',
  name: 'Martes sin código',
  discountCode: null,
  space: null,
  endsAt: '2026-12-13T04:59:59.999Z',
};

const codeBase: DiscountCode = {
  id: 'code-1',
  establishmentId: 'est-1',
  code: 'VERANO10',
  percentage: 10,
  validFrom: '2026-12-01T05:00:00.000Z',
  validUntil: '2027-01-31T04:59:59.999Z',
  active: true,
  usedAt: null,
  usedByBookingId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const freeCode: DiscountCode = {
  ...codeBase,
  id: 'code-3',
  code: 'LIBRE20',
  percentage: 20,
};

const usedCode: DiscountCode = {
  ...codeBase,
  id: 'code-2',
  code: 'USADO5',
  percentage: 5,
  usedAt: '2026-12-02T15:00:00.000Z',
  usedByBookingId: 'booking-9',
};

interface Harness {
  promotions: Promotion[];
  codes: DiscountCode[];
  lastWrite: () => { url: string; method: string; body: Record<string, unknown> };
}

/**
 * Transporte en memoria con el contrato de `discounts`: lista, alta, edición y
 * baja lógica. Las respuestas de error se fijan por prueba con `fail`.
 */
function installDiscounts(
  initial: { promotions?: Promotion[]; codes?: DiscountCode[] } = {},
): Harness {
  const promotions = [...(initial.promotions ?? [promotionBase, promotionWithoutCode])];
  const codes = [...(initial.codes ?? [codeBase, freeCode, usedCode])];

  const handler = (config: { url?: string; method?: string; data?: unknown }): TransportReply => {
    const url = config.url ?? '';
    const method = (config.method ?? 'get').toLowerCase();
    const body =
      typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});

    if (url.endsWith('/promotions') && method === 'get') {
      return { status: 200, data: promotions };
    }
    if (url.endsWith('/promotions') && method === 'post') {
      const created: Promotion = {
        ...promotionBase,
        id: `promo-${promotions.length + 1}`,
        name: body.name,
        description: body.description ?? null,
        startsAt: body.startsAt ?? null,
        endsAt: body.endsAt ?? null,
        space: body.spaceId
          ? { id: body.spaceId, name: 'Cancha Norte', slug: 'norte' }
          : null,
        discountCode: body.discountCodeId
          ? {
              id: body.discountCodeId,
              code: 'VERANO10',
              percentage: 10,
              active: true,
              usedAt: null,
            }
          : null,
      };
      promotions.unshift(created);
      return { status: 201, data: created };
    }
    if (/\/promotions\/[^/]+$/.test(url) && method === 'patch') {
      const id = url.split('/').at(-1)!;
      const current = promotions.find((item) => item.id === id)!;
      const updated: Promotion = { ...current, ...body };
      promotions[promotions.indexOf(current)] = updated;
      return { status: 200, data: updated };
    }
    if (url.endsWith('/discount-codes') && method === 'get') {
      return { status: 200, data: codes };
    }
    if (url.endsWith('/discount-codes') && method === 'post') {
      const created: DiscountCode = {
        ...codeBase,
        id: `code-${codes.length + 1}`,
        code: body.code,
        percentage: body.percentage,
        validFrom: body.validFrom,
        validUntil: body.validUntil,
      };
      codes.unshift(created);
      return { status: 201, data: created };
    }
    if (/\/discount-codes\/[^/]+\/deactivate$/.test(url) && method === 'post') {
      const id = url.split('/').at(-2)!;
      const current = codes.find((item) => item.id === id)!;
      const updated: DiscountCode = { ...current, active: false };
      codes[codes.indexOf(current)] = updated;
      return { status: 200, data: updated };
    }
    if (url.endsWith('/spaces') && method === 'get') {
      return {
        status: 200,
        data: [
          {
            id: 'space-1',
            name: 'Cancha Norte',
            slug: 'norte',
            sport: 'futbol5',
            presentationImageUrl: null,
            slotMinutes: 60,
            bufferMinutes: 0,
            basePriceMinor: '4500000',
            status: 'active',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
            operatingHours: [],
          },
        ],
      };
    }
    return { status: 200, data: null };
  };

  transport = installTransport(handler);

  return {
    promotions,
    codes,
    lastWrite: () => {
      const write = [...transport.requests]
        .reverse()
        .find((request) =>
          ['post', 'patch'].includes((request.method ?? 'get').toLowerCase()),
        );
      const data = write?.data;
      return {
        url: write?.url ?? '',
        method: (write?.method ?? '').toLowerCase(),
        body:
          typeof data === 'string'
            ? JSON.parse(data)
            : ((data as Record<string, unknown>) ?? {}),
      };
    },
  };
}

describe('contenido del dueño: noticias por HTTP', () => {
  let published: NewsItem[];
  let requests: string[];

  function handler(config: { url?: string; method?: string; data?: unknown }): TransportReply {
    const url = config.url ?? '';
    const method = (config.method ?? 'get').toLowerCase();
    const body =
      typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});
    requests.push(`${method} ${url}`);

    if (method === 'get' && url.endsWith('/news') && url.includes('/establishments/')) {
      return { status: 200, data: { items: published, nextCursor: null, hasMore: false } };
    }
    if (method === 'get' && url.endsWith('/news')) {
      return { status: 200, data: { items: [], nextCursor: null, hasMore: false } };
    }
    if (method === 'post' && url.endsWith('/news')) {
      const created: NewsItem = {
        id: `news-${published.length + 1}`,
        establishmentId: 'est-1',
        title: body.title,
        body: body.body,
        publishedAt: '2026-12-12T10:00:00.000Z',
        endsAt: body.endsAt ?? null,
      };
      published = [created, ...published];
      return { status: 201, data: created };
    }
    return { status: 200, data: null };
  }

  beforeEach(() => {
    denied.clear();
    toast.success.mockReset();
    toast.error.mockReset();
    requests = [];
    published = [
      {
        id: 'news-1',
        establishmentId: 'est-1',
        title: 'Torneo de fin de semana',
        body: 'Inscripciones abiertas en la sede.',
        publishedAt: '2026-12-10T10:00:00.000Z',
        endsAt: null,
      },
    ];
    transport = installTransport(handler);
  });

  afterEach(() => {
    transport?.restore();
    cleanup();
  });

  it('lista lo que sirve la API, sin siembra local', async () => {
    renderWithRouter(<NoticiasPage />);

    expect(await screen.findByText('Torneo de fin de semana')).toBeTruthy();
    expect(screen.queryByText('¡Nuevas canchas disponibles!')).toBeNull();
    expect(requests).toContain('get /establishments/est-1/news');
  });

  it('publica una noticia de sede contra el API', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Noticia de prueba' },
    });
    fireEvent.change(screen.getByLabelText(/Contenido/), {
      target: { value: 'Cuerpo de la noticia' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(await screen.findByText('Noticia de prueba')).toBeTruthy();
    expect(requests).toContain('post /establishments/est-1/news');
    expect(toast.success).toHaveBeenCalled();
  });

  it('valida antes de publicar y no manda la petición', async () => {
    renderWithRouter(<NoticiasPage />);
    await screen.findByText('Torneo de fin de semana');

    fireEvent.click(screen.getByRole('button', { name: 'Publicar noticia' }));

    expect(requests.some((entry) => entry.startsWith('post '))).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('promociones contra el contrato de la API', () => {
  let harness: Harness;

  afterEach(() => {
    transport?.restore();
    cleanup();
  });

  beforeEach(() => {
    denied.clear();
    toast.success.mockReset();
    toast.error.mockReset();
    harness = installDiscounts();
  });

  it('pinta el listado con cancha, código y estado', async () => {
    renderWithRouter(<PromocionesPage />);

    expect(await screen.findByText('Noche de fútbol')).toBeTruthy();
    expect(screen.getByText('Martes sin código')).toBeTruthy();
    expect(screen.getAllByText('Cancha Norte').length).toBeGreaterThan(0);
    expect(screen.getAllByText('VERANO10').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sin código').length).toBeGreaterThan(0);
  });

  it('crea con código opcional y sin código, con la vigencia del día local', async () => {
    renderWithRouter(<PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Martes de pádel' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de inicio/), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de fin/), {
      target: { value: '2026-12-20' },
    });
    // La lista de códigos llega con su propia consulta: sin esperar la opción,
    // el `select` ignoraría el valor.
    // VERANO10 ya pertenece a «Noche de fútbol»: el selector solo ofrece libres.
    expect(await screen.findByRole('option', { name: /LIBRE20/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Código de descuento/), {
      target: { value: 'code-3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    const withCode = harness.lastWrite().body;
    expect(withCode).toMatchObject({
      name: 'Martes de pádel',
      discountCodeId: 'code-3',
      // 05:00Z es la medianoche de Bogotá (UTC-5).
      startsAt: '2026-12-05T05:00:00.000Z',
      endsAt: '2026-12-21T04:59:59.999Z',
    });

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Jueves sin código' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de inicio/), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de fin/), {
      target: { value: '2026-12-21' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    const withoutCode = harness.lastWrite().body;
    expect(withoutCode.name).toBe('Jueves sin código');
    expect(withoutCode).not.toHaveProperty('discountCodeId');
  });

  it('el detalle funciona sin códigos y valida la vigencia antes de guardar', async () => {
    harness = installDiscounts({ promotions: [promotionWithoutCode], codes: [] });
    renderWithRouter(<PromocionesPage />);
    await screen.findByText('Martes sin código');

    fireEvent.click(screen.getByRole('button', { name: 'Ver Martes sin código' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Código:/)).toBeTruthy();
    expect(within(dialog).getAllByText(/Sin código/).length).toBeGreaterThan(0);

    const validity = within(dialog).getByLabelText('Actualizar vigencia');
    fireEvent.change(validity, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'Selecciona una fecha de fin.',
    );

    fireEvent.change(validity, { target: { value: '2026-11-30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'La fecha de fin no puede ser anterior al inicio.',
    );

    fireEvent.change(validity, { target: { value: '2026-12-02' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'La promoción quedaría vencida.',
    );
    expect(toast.success).not.toHaveBeenCalled();

    fireEvent.change(validity, { target: { value: '2026-12-24' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar vigencia' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(harness.lastWrite().body).toEqual({ endsAt: '2026-12-25T04:59:59.999Z' });
    expect(harness.promotions.find((item) => item.id === 'promo-2')?.endsAt).toBe(
      '2026-12-25T04:59:59.999Z',
    );
  });

  it('conserva el formulario y muestra el error cuando la API rechaza el nombre', async () => {
    installDiscounts();
    transport.setHandler((config) => {
      if (
        (config.method ?? 'get').toLowerCase() === 'post' &&
        config.url?.endsWith('/promotions')
      ) {
        return {
          status: 409,
          data: {
            status: 409,
            code: 'PROMOTION_NAME_EXISTS',
            message: 'La promoción Noche de fútbol ya existe en esta sede.',
          },
        };
      }
      return { status: 200, data: [] };
    });

    renderWithRouter(<PromocionesPage />);
    await waitFor(() => expect(transport.requests.length).toBeGreaterThan(0));

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Noche de fútbol' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de inicio/), {
      target: { value: '2026-12-05' },
    });
    fireEvent.change(screen.getByLabelText(/^Fecha de fin/), {
      target: { value: '2026-12-20' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar promoción' }));

    expect(
      await screen.findByText('Ya existe una promoción con ese nombre en esta sede.'),
    ).toBeTruthy();
    // El dueño corrige sin volver a escribir todo.
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
      'Noche de fútbol',
    );
    expect((screen.getByLabelText(/^Fecha de fin/) as HTMLInputElement).value).toBe(
      '2026-12-20',
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('edita una promoción con el formulario precargado y envía solo los cambios', async () => {
    installDiscounts();
    renderWithRouter(<PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Noche de fútbol' }));
    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe(
      'Noche de fútbol',
    );
    expect(
      (screen.getByLabelText(/^Código de descuento/) as HTMLSelectElement).value,
    ).toBe('code-1');

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Noche de fútbol 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(harness.lastWrite().body).toEqual({ name: 'Noche de fútbol 2' });
    expect(harness.lastWrite().method).toBe('patch');
  });

  it('edita una promoción vencida sin mover su vigencia', async () => {
    harness = installDiscounts({
      promotions: [
        {
          ...promotionBase,
          endsAt: '2026-11-20T04:59:59.999Z',
        },
      ],
      codes: [],
    });
    renderWithRouter(<PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Noche de fútbol' }));
    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Noche de fútbol 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(harness.lastWrite().body).toEqual({ name: 'Noche de fútbol 2' });
    expect(
      screen.queryByText('La promoción quedaría vencida desde el inicio.'),
    ).toBeNull();
  });

  it('no expone el formulario ni las acciones sin price:manage', async () => {
    denied.add('price:manage');
    renderWithRouter(<PromocionesPage />);
    await screen.findByText('Noche de fútbol');

    expect(screen.queryByRole('button', { name: 'Publicar promoción' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editar Noche de fútbol' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver Noche de fútbol' })).toBeTruthy();
  });
});

describe('códigos contra el contrato de la API', () => {
  let harness: Harness;

  afterEach(() => {
    transport?.restore();
    cleanup();
  });

  beforeEach(() => {
    denied.clear();
    toast.success.mockReset();
    toast.error.mockReset();
    harness = installDiscounts();
  });

  it('lista códigos con porcentaje, asociación y estado', async () => {
    renderWithRouter(<CodigosPage />);

    expect(await screen.findByText('VERANO10')).toBeTruthy();
    expect(screen.getByText('USADO5')).toBeTruthy();
    expect(screen.getByText('10%')).toBeTruthy();
    expect(screen.getByText('Noche de fútbol')).toBeTruthy();
    expect(screen.getByText('USADO5').closest('tr')?.textContent).toContain('Usado');
  });

  it('genera el código y crea con porcentaje y vigencia ISO', async () => {
    renderWithRouter(<CodigosPage />);
    await screen.findByText('VERANO10');

    fireEvent.click(screen.getByRole('button', { name: /Generar código/i }));
    const codeInput = screen.getByLabelText(/Código promocional/) as HTMLInputElement;
    expect(codeInput.value.length).toBe(8);

    fireEvent.change(screen.getByLabelText(/Código promocional/), {
      target: { value: 'OTONO15' },
    });
    fireEvent.change(screen.getByLabelText(/Porcentaje de descuento/), {
      target: { value: '15' },
    });
    fireEvent.change(screen.getByLabelText(/Vigente desde/), {
      target: { value: '2026-12-06' },
    });
    fireEvent.change(screen.getByLabelText(/Vigente hasta/), {
      target: { value: '2027-01-15' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(harness.lastWrite().body).toEqual({
      code: 'OTONO15',
      percentage: 15,
      validFrom: '2026-12-06T05:00:00.000Z',
      validUntil: '2027-01-16T04:59:59.999Z',
    });
    expect(harness.codes.some((item) => item.code === 'OTONO15')).toBe(true);
  });

  it('rechaza porcentajes fuera de rango y vigencias invertidas sin llamar a la API', async () => {
    harness = installDiscounts({ promotions: [], codes: [] });
    renderWithRouter(<CodigosPage />);
    await screen.findByText('Todavía no has creado códigos.');

    fireEvent.change(screen.getByLabelText(/Código promocional/), {
      target: { value: 'MALPORC' },
    });
    fireEvent.change(screen.getByLabelText(/Porcentaje de descuento/), {
      target: { value: '150' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    expect(
      await screen.findByText('El porcentaje debe ser un entero entre 1 y 100.'),
    ).toBeTruthy();
    const postsBefore = transport.requests.filter(
      (request) => (request.method ?? 'get').toLowerCase() === 'post',
    ).length;
    expect(postsBefore).toBe(0);

    fireEvent.change(screen.getByLabelText(/Porcentaje de descuento/), {
      target: { value: '20' },
    });
    fireEvent.change(screen.getByLabelText(/Vigente desde/), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByLabelText(/Vigente hasta/), {
      target: { value: '2026-12-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    expect(await screen.findByText('El fin debe ser posterior al inicio.')).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('conserva el formulario cuando el código ya existe en la sede', async () => {
    harness = installDiscounts({ promotions: [], codes: [codeBase] });
    transport.setHandler((config) => {
      const method = (config.method ?? 'get').toLowerCase();
      if (method === 'post' && config.url?.endsWith('/discount-codes')) {
        return {
          status: 409,
          data: {
            status: 409,
            code: 'DISCOUNT_CODE_EXISTS',
            message: 'El código VERANO10 ya existe en esta sede.',
          },
        };
      }
      if (config.url?.endsWith('/discount-codes')) {
        return { status: 200, data: [codeBase] };
      }
      return { status: 200, data: [] };
    });

    renderWithRouter(<CodigosPage />);
    await screen.findByText('VERANO10');

    fireEvent.change(screen.getByLabelText(/Código promocional/), {
      target: { value: 'verano10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear código promocional' }));

    expect(
      await screen.findByText('Ya existe un código con ese nombre en esta sede.'),
    ).toBeTruthy();
    expect((screen.getByLabelText(/Código promocional/) as HTMLInputElement).value).toBe(
      'VERANO10',
    );
  });

  it('desactiva un código vigente y no ofrece la baja a los ya usados', async () => {
    renderWithRouter(<CodigosPage />);
    await screen.findByText('VERANO10');

    expect(screen.queryByRole('button', { name: 'Desactivar USADO5' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar VERANO10' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(harness.lastWrite().url).toBe(
      '/establishments/est-1/discount-codes/code-1/deactivate',
    );
    expect(harness.codes.find((item) => item.id === 'code-1')?.active).toBe(false);
  });

  it('no expone el formulario ni la baja sin price:manage', async () => {
    denied.add('price:manage');
    renderWithRouter(<CodigosPage />);
    await screen.findByText('VERANO10');

    expect(
      screen.queryByRole('button', { name: 'Crear código promocional' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desactivar VERANO10' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copiar VERANO10' })).toBeTruthy();
  });
});
