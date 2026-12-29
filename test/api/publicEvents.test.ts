import {
  sampleData,
  item,
  pagePayload,
  makePublicEventsQueryParamsInput,
  makePublicEventsQueryParamsInput2,
  makeItem,
  makeItem2,
  makeItem3,
  makeItem4,
  makeItem5,
  makeItem6,
  makeItem7,
  makePagePayload,
  makeHttp200PagePayload,
  makePublicEventsInput,
  makeHttp500Message,
  makeHttp200Item,
  mockFetchPublicEvent,
  makeHttp200Id,
  mockEvId,
  makeItem8,
  makeItem9,
  makeItem10,
} from './mocks/publicEvents.mock';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PUBLIC_EVENTS_MAX_FACET_PAGES, PUBLIC_EVENTS_MAX_PAGE_SIZE, PUBLIC_EVENTS_PAGE_SIZE, buildPublicEventsQueryParams, collectPublicEventFilters, fetchPublicEvent, fetchPublicEvents, normalizePublicEvent, normalizePublicEventList, type PublicEventList } from '../../src/api/publicEvents';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
});

describe('buildPublicEventsQueryParams', () => {
  it('usa page/pageSize del contrato y omite filtros vacíos', () => {
    expect(
      buildPublicEventsQueryParams(makePublicEventsQueryParamsInput()),
    ).toEqual({ page: 1, pageSize: PUBLIC_EVENTS_PAGE_SIZE });
  });

  it('envía ciudad y deporte recortados y acota la página pedida', () => {
    expect(
      buildPublicEventsQueryParams(makePublicEventsQueryParamsInput2()),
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
      item(makeItem()),
    );

    expect(event).not.toBeNull();
    expect(event?.establishment.city).toBeNull();
    expect(event?.startsAt).toBeNull();
    expect(event?.endsAt).toBeNull();
    expect(event?.remainingSlots).toBeNull();
    expect(event?.registrationOpen).toBe(false);
  });

  it('acepta cero cupos como dato real del servidor', () => {
    const event = normalizePublicEvent(item(makeItem2()));
    expect(event?.remainingSlots).toBe(0);
  });

  it('descarta items sin identidad, nombre, deporte o sede', () => {
    expect(normalizePublicEvent(item(makeItem3()))).toBeNull();
    expect(normalizePublicEvent(item(makeItem4()))).toBeNull();
    expect(normalizePublicEvent(item(makeItem5()))).toBeNull();
    expect(normalizePublicEvent(item(makeItem6()))).toBeNull();
    expect(
      normalizePublicEvent(
        item(makeItem7()),
      ),
    ).toBeNull();
    expect(normalizePublicEvent(null)).toBeNull();
  });
});

describe('normalizePublicEventList', () => {
  it('lee el sobre del contrato y descarta solo los items inválidos', () => {
    const list = normalizePublicEventList(
      pagePayload(makePagePayload(), sampleData.pagePayloadValue),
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
    transport.setHandler(() => (makeHttp200PagePayload()));

    const list = await fetchPublicEvents(makePublicEventsInput());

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
    transport.setHandler(() => (makeHttp500Message()));

    await expect(fetchPublicEvents()).rejects.toMatchObject({ status: 500 });
  });
});

describe('fetchPublicEvent', () => {
  it('pide el detalle por id codificado', async () => {
    transport.setHandler(() => (makeHttp200Item()));

    const event = await fetchPublicEvent(mockFetchPublicEvent);

    expect(transport.requests[0].url).toBe('/public/events/ev%2F1');
    expect(event.name).toBe('Copa Abierta');
  });

  it('falla cuando la API responde un item sin datos mínimos', async () => {
    transport.setHandler(() => (makeHttp200Id()));

    await expect(fetchPublicEvent(mockEvId)).rejects.toThrow(/sin los datos mínimos/);
  });
});

describe('collectPublicEventFilters', () => {
  it('deriva ciudades y deportes de páginas acotadas y sin repetir', async () => {
    const pages: Record<number, PublicEventList> = {
      1: {
        items: [
          normalizePublicEvent(item())!,
          normalizePublicEvent(
            item(makeItem8()),
          )!,
          normalizePublicEvent(
            item(makeItem9()),
          )!,
        ],
        page: sampleData.page,
        pageSize: PUBLIC_EVENTS_PAGE_SIZE,
        total: sampleData.total,
        totalPages: sampleData.pagePayloadValue,
      },
      2: {
        items: [normalizePublicEvent(item(makeItem10()))!],
        page: sampleData.pagePayloadValue,
        pageSize: PUBLIC_EVENTS_PAGE_SIZE,
        total: sampleData.total,
        totalPages: sampleData.pagePayloadValue,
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
        total: sampleData.total2,
        totalPages: sampleData.totalPages,
      };
    });

    expect(requested).toHaveLength(PUBLIC_EVENTS_MAX_FACET_PAGES);
  });
});
