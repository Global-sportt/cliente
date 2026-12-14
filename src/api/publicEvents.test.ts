import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PUBLIC_EVENTS_MAX_FACET_PAGES,
  PUBLIC_EVENTS_MAX_PAGE_SIZE,
  PUBLIC_EVENTS_PAGE_SIZE,
  buildPublicEventsQueryParams,
  collectPublicEventFilters,
  fetchPublicEvent,
  fetchPublicEvents,
  normalizePublicEvent,
  normalizePublicEventList,
  type PublicEventList,
} from './publicEvents';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
});

function item(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ev-1',
    name: 'Copa Abierta',
    sport: 'Fútbol',
    establishment: {
      id: 'est-1',
      name: 'Sede Norte',
      slug: 'sede-norte',
      city: 'Bogotá',
    },
    startsAt: '2027-01-10T12:00:00.000Z',
    endsAt: '2027-01-11T12:00:00.000Z',
    remainingSlots: 8,
    registrationOpen: true,
    ...overrides,
  };
}

function pagePayload(items: unknown[] = [], total = items.length) {
  return {
    items,
    page: 1,
    pageSize: PUBLIC_EVENTS_PAGE_SIZE,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / PUBLIC_EVENTS_PAGE_SIZE),
  };
}

describe('buildPublicEventsQueryParams', () => {
  it('usa page/pageSize del contrato y omite filtros vacíos', () => {
    expect(
      buildPublicEventsQueryParams({ city: '  ', sport: null, page: 0, pageSize: 0 }),
    ).toEqual({ page: 1, pageSize: PUBLIC_EVENTS_PAGE_SIZE });
  });

  it('envía ciudad y deporte recortados y acota la página pedida', () => {
    expect(
      buildPublicEventsQueryParams({
        city: '  Medellín ',
        sport: ' Baloncesto',
        page: 2.9,
        pageSize: 200,
      }),
    ).toEqual({
      city: 'Medellín',
      sport: 'Baloncesto',
      page: 2,
      pageSize: PUBLIC_EVENTS_MAX_PAGE_SIZE,
    });
  });
});

describe('normalizePublicEvent', () => {
  it('conserva el item íntegro del contrato', () => {
    expect(normalizePublicEvent(item())).toEqual({
      id: 'ev-1',
      name: 'Copa Abierta',
      sport: 'Fútbol',
      establishment: {
        id: 'est-1',
        name: 'Sede Norte',
        slug: 'sede-norte',
        city: 'Bogotá',
      },
      startsAt: '2027-01-10T12:00:00.000Z',
      endsAt: '2027-01-11T12:00:00.000Z',
      remainingSlots: 8,
      registrationOpen: true,
    });
  });

  it('no inventa datos: fechas ilegibles, ciudad y cupos ausentes quedan en null', () => {
    const event = normalizePublicEvent(
      item({
        establishment: { id: 'est-2', name: 'Sede Sur', slug: 'sede-sur' },
        startsAt: 'sin-fecha',
        endsAt: undefined,
        remainingSlots: 'muchos',
        registrationOpen: 'sí',
      }),
    );

    expect(event).not.toBeNull();
    expect(event?.establishment.city).toBeNull();
    expect(event?.startsAt).toBeNull();
    expect(event?.endsAt).toBeNull();
    expect(event?.remainingSlots).toBeNull();
    expect(event?.registrationOpen).toBe(false);
  });

  it('acepta cero cupos como dato real del servidor', () => {
    const event = normalizePublicEvent(item({ remainingSlots: 0 }));
    expect(event?.remainingSlots).toBe(0);
  });

  it('descarta items sin identidad, nombre, deporte o sede', () => {
    expect(normalizePublicEvent(item({ id: ' ' }))).toBeNull();
    expect(normalizePublicEvent(item({ name: '' }))).toBeNull();
    expect(normalizePublicEvent(item({ sport: null }))).toBeNull();
    expect(normalizePublicEvent(item({ establishment: null }))).toBeNull();
    expect(
      normalizePublicEvent(
        item({ establishment: { id: 'est-1', name: 'Sede', slug: '' } }),
      ),
    ).toBeNull();
    expect(normalizePublicEvent(null)).toBeNull();
  });
});

describe('normalizePublicEventList', () => {
  it('lee el sobre del contrato y descarta solo los items inválidos', () => {
    const list = normalizePublicEventList(
      pagePayload([item(), item({ id: 'ev-2', name: 'Copa Dos' }), { id: 'roto' }], 2),
    );

    expect(list.items.map((event) => event.id)).toEqual(['ev-1', 'ev-2']);
    expect(list).toMatchObject({ page: 1, pageSize: PUBLIC_EVENTS_PAGE_SIZE, total: 2 });
    expect(list.totalPages).toBe(1);
  });

  it('tolera un sobre vacío sin inventar totales', () => {
    expect(normalizePublicEventList(null)).toEqual({
      items: [],
      page: 1,
      pageSize: PUBLIC_EVENTS_PAGE_SIZE,
      total: 0,
      totalPages: 0,
    });
  });
});

describe('fetchPublicEvents', () => {
  it('pide /public/events con los parámetros del contrato', async () => {
    transport.setHandler(() => ({ status: 200, data: pagePayload([item()], 1) }));

    const list = await fetchPublicEvents({ city: 'Bogotá', sport: 'Fútbol', page: 2 });

    expect(transport.requests).toHaveLength(1);
    expect(transport.requests[0].url).toBe('/public/events');
    expect(transport.requests[0].params).toEqual({
      city: 'Bogotá',
      sport: 'Fútbol',
      page: 2,
      pageSize: PUBLIC_EVENTS_PAGE_SIZE,
    });
    expect(list.items[0].id).toBe('ev-1');
  });

  it('propaga el error de la API en vez de devolver una lista falsa', async () => {
    transport.setHandler(() => ({ status: 500, data: { message: 'caído' } }));

    await expect(fetchPublicEvents()).rejects.toMatchObject({ status: 500 });
  });
});

describe('fetchPublicEvent', () => {
  it('pide el detalle por id codificado', async () => {
    transport.setHandler(() => ({ status: 200, data: item() }));

    const event = await fetchPublicEvent('ev/1');

    expect(transport.requests[0].url).toBe('/public/events/ev%2F1');
    expect(event.name).toBe('Copa Abierta');
  });

  it('falla cuando la API responde un item sin datos mínimos', async () => {
    transport.setHandler(() => ({ status: 200, data: { id: 'ev-1' } }));

    await expect(fetchPublicEvent('ev-1')).rejects.toThrow(/sin los datos mínimos/);
  });
});

describe('collectPublicEventFilters', () => {
  it('deriva ciudades y deportes de páginas acotadas y sin repetir', async () => {
    const pages: Record<number, PublicEventList> = {
      1: {
        items: [
          normalizePublicEvent(item())!,
          normalizePublicEvent(
            item({
              id: 'ev-2',
              sport: 'Baloncesto',
              establishment: { id: 'est-2', name: 'Sede Sur', slug: 'sede-sur', city: 'Cali' },
            }),
          )!,
          normalizePublicEvent(
            item({
              id: 'ev-3',
              establishment: { id: 'est-3', name: 'Sede Centro', slug: 'centro', city: null },
            }),
          )!,
        ],
        page: 1,
        pageSize: PUBLIC_EVENTS_PAGE_SIZE,
        total: 4,
        totalPages: 2,
      },
      2: {
        items: [normalizePublicEvent(item({ id: 'ev-4', sport: 'Fútbol' }))!],
        page: 2,
        pageSize: PUBLIC_EVENTS_PAGE_SIZE,
        total: 4,
        totalPages: 2,
      },
    };
    const requested: number[] = [];

    const filters = await collectPublicEventFilters(async (query) => {
      requested.push(query.page ?? 1);
      return pages[query.page ?? 1];
    });

    expect(requested).toEqual([1, 2]);
    expect(filters.cities).toEqual(['Bogotá', 'Cali']);
    expect(filters.sports).toEqual(['Baloncesto', 'Fútbol']);
  });

  it('no recorre más páginas que el tope cuando el listado es largo', async () => {
    const requested: number[] = [];

    await collectPublicEventFilters(async (query) => {
      requested.push(query.page ?? 1);
      return {
        items: [],
        page: query.page ?? 1,
        pageSize: PUBLIC_EVENTS_PAGE_SIZE,
        total: 999,
        totalPages: 99,
      };
    });

    expect(requested).toHaveLength(PUBLIC_EVENTS_MAX_FACET_PAGES);
  });
});
