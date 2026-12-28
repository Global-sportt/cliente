/** @vitest-environment jsdom */
import {
  sampleData,
  publicItem,
  panelItem,
  failure,
  makeNewsItemInput,
  makeNewsItemInput2,
  makeNewsPageInput,
  makeNewsPageInput2,
  makeHttp200Items,
  mockEstablishmentId,
  makeVenueNewsInput,
  makeHttp201Response,
  makePublishVenueNews,
  makeHttp201Response2,
  makePublishGeneralNews,
  makeHttp201Id,
  makePublishVenueNews2,
  makeHttp200PublicItem,
  makeHttp200Items2,
  makePublicNewsInput,
  mockNewsId,
  makeNewsNotFoundError,
  mockFetchPublicNewsItem,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  makeHttp201Response3,
  mockEmail2,
  makePublishGeneralNews2,
  makeErrorError,
  makeHttp200Items3,
  makeGeneralNewsInput,
  makeHttp200Id,
  mockFetchPublicNewsItem2,
  makeRunLateSessionSwitch,
} from './mocks/news.mock';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, login, logout } from '../../src/api/client';
import { PREVIEW_USER } from '../../src/auth/routePreview';
import {
  fetchGeneralNews,
  fetchPublicNews,
  fetchPublicNewsItem,
  fetchVenueNews,
  newsErrorMessage,
  normalizeNewsItem,
  normalizeNewsPage,
  publishGeneralNews,
  publishVenueNews,
} from '../../src/api/news';
import { installTransport, runLateSessionSwitch } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('noticias: contrato', () => {
  it('normaliza la noticia pública, que no trae authorId', () => {
    const item = normalizeNewsItem(publicItem);

    expect(item).toEqual(publicItem);
    expect(item).not.toHaveProperty('authorId');
  });

  it('conserva la vigencia y el autor del panel', () => {
    expect(
      normalizeNewsItem(makeNewsItemInput()),
    ).toMatchObject({ authorId: 'user-1', endsAt: '2030-01-05T05:00:00.000Z' });

    expect(normalizeNewsItem({ ...panelItem, endsAt: undefined })?.endsAt).toBeNull();
  });

  it('descarta filas sin id, título, cuerpo o fecha', () => {
    expect(normalizeNewsItem(null)).toBeNull();
    expect(normalizeNewsItem({ ...publicItem, title: undefined })).toBeNull();
    expect(normalizeNewsItem(makeNewsItemInput2())).toBeNull();
  });

  it('acepta la página con cursor y también un array suelto', () => {
    expect(
      normalizeNewsPage(makeNewsPageInput()),
    ).toEqual({ items: [publicItem], nextCursor: 'c-2', hasMore: true });

    expect(normalizeNewsPage([publicItem])).toEqual({
      items: [publicItem],
      nextCursor: null,
      hasMore: false,
    });
  });

  it('rechaza un listado que no es una página', () => {
    expect(() => normalizeNewsPage(makeNewsPageInput2())).toThrow(
      /listado de noticias inválido/,
    );
  });
});

describe('noticias: transporte', () => {
  it('consulta las noticias de la sede con limit y cursor', async () => {
    transport = installTransport(() => (makeHttp200Items()));

    const page = await fetchVenueNews(mockEstablishmentId, makeVenueNewsInput());

    expect(page.items).toHaveLength(1);
    expect(transport.requests[0]?.url).toBe('/establishments/est-1/news');
    expect(transport.requests[0]?.params).toEqual({ limit: 50, cursor: undefined });
  });

  it('publica en la sede y devuelve la noticia creada', async () => {
    transport = installTransport(() => (makeHttp201Response()));

    const created = await publishVenueNews(mockEstablishmentId, makePublishVenueNews());

    expect(created.title).toBe('Nueva');
    expect(transport.requests[0]).toMatchObject({
      url: '/establishments/est-1/news',
      method: 'post',
    });
    expect(JSON.parse(String(transport.requests[0]?.data))).toEqual({
      title: 'Nueva',
      body: 'Cuerpo',
    });
  });

  it('publica una noticia general en /news y envía la vigencia', async () => {
    transport = installTransport(() => (makeHttp201Response2()));

    await publishGeneralNews(makePublishGeneralNews());

    expect(transport.requests[0]?.url).toBe('/news');
    expect(JSON.parse(String(transport.requests[0]?.data))).toEqual({
      title: 'Aviso',
      body: 'Contenido',
      endsAt: '2030-01-05T05:00:00.000Z',
    });
  });

  it('rechaza una respuesta de alta sin noticia', async () => {
    transport = installTransport(() => (makeHttp201Id()));

    await expect(
      publishVenueNews(mockEstablishmentId, makePublishVenueNews2()),
    ).rejects.toThrow(/no devolvió la noticia publicada/);
  });

  it('consulta el feed público sin token y su detalle', async () => {
    transport = installTransport((config) => {
      if (config.url === '/public/news/news-1') {
        return makeHttp200PublicItem();
      }
      return makeHttp200Items2();
    });

    const page = await fetchPublicNews(makePublicNewsInput());
    const item = await fetchPublicNewsItem(mockNewsId);

    expect(page.items[0]?.id).toBe('news-1');
    expect(item.title).toBe('Torneo de fin de semana');
    expect(transport.requests[0]?.url).toBe('/public/news');
    expect(transport.requests[0]?.headers.Authorization).toBeUndefined();
    expect(transport.requests[1]?.url).toBe('/public/news/news-1');
  });

  it('propaga el 404 del detalle público', async () => {
    transport = installTransport(() => (makeNewsNotFoundError()));

    await expect(fetchPublicNewsItem(mockFetchPublicNewsItem)).rejects.toMatchObject({
      status: 404,
      code: 'NEWS_NOT_FOUND',
    });
  });
});

describe('noticias: sesión', () => {
  it('descarta la noticia publicada si la cuenta cambia mientras la API responde', async () => {
    let account = 'first';
    transport = installTransport(async ({ url, method }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: account }, accessToken: account },
        };
      }
      if (path === '/auth/logout') return makeHttp204Response();
      if (path === '/news' && method === 'post') {
        account = 'second';
        await login(mockEmail, mockPassword);
        return makeHttp201Response3();
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail2, mockPassword);
    try {
      await expect(
        publishGeneralNews(makePublishGeneralNews2()),
      ).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/news',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });
});

describe('noticias: copy de errores', () => {
  it('no filtra el texto crudo de un 5xx', () => {
    expect(
      newsErrorMessage(
        new ApiError(503, makeErrorError()),
        sampleData.list,
      ),
    ).toBe('El servidor no respondió correctamente. Intenta de nuevo en unos minutos.');
  });

  it('traduce capacidad, sesión y validación', () => {
    expect(newsErrorMessage(failure(sampleData.failureValue, sampleData.capabilityDenied), sampleData.publish)).toContain(
      'no incluye noticias',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue2, sampleData.unauthenticated), sampleData.list)).toContain(
      'sesión expiró',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue3, sampleData.validationError), sampleData.publish)).toContain(
      'vigencia',
    );
  });
});

describe('noticias: feed general y detalle inválido', () => {
  it('consulta las noticias generales con limit y cursor', async () => {
    transport = installTransport(() => (makeHttp200Items3()));

    const page = await fetchGeneralNews(makeGeneralNewsInput());

    expect(transport.requests[0].url).toBe('/news');
    expect(transport.requests[0].params).toEqual({ limit: 10, cursor: 'n1' });
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe('n2');
  });

  it('rechaza un detalle público sin los campos mínimos', async () => {
    transport = installTransport(() => (makeHttp200Id()));

    await expect(fetchPublicNewsItem(mockNewsId)).rejects.toMatchObject({
      status: 502,
      problem: { code: 'NEWS_CONTRACT_INVALID' },
    });
  });

  it('el detalle público codifica el id en la ruta', async () => {
    transport = installTransport(() => (makeHttp200PublicItem()));

    await fetchPublicNewsItem(mockFetchPublicNewsItem2);

    expect(transport.requests[0].url).toBe('/public/news/a%2Fb');
  });

  it('cada estado del API tiene su frase sin filtrar el 5xx', () => {
    expect(newsErrorMessage(failure(sampleData.zero, sampleData.network), sampleData.list)).toContain('conectar');
    expect(newsErrorMessage(failure(sampleData.failureValue2, sampleData.unauthorized), sampleData.list)).toContain(
      'sesión expiró',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue4, sampleData.unavailable), sampleData.list)).toContain(
      'servidor',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue, sampleData.capabilityDenied), sampleData.publish)).toContain(
      'plan',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue, sampleData.permissionDenied), sampleData.list)).toContain(
      'leer',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue, sampleData.permissionDenied), sampleData.publish)).toContain(
      'publicar',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue5, sampleData.notFound), sampleData.list)).toContain(
      'ya no está publicada',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue6, sampleData.validationError), sampleData.publish)).toContain(
      'vigencia',
    );
    expect(newsErrorMessage(failure(sampleData.failureValue7, sampleData.teapot), sampleData.publish)).toBe(
      'No pudimos publicar la noticia. Intenta de nuevo.',
    );
  });
});

describe('noticias: sesión que inició la publicación', () => {
  let sessionTransport: ReturnType<typeof installTransport>;

  beforeEach(() => {
    sessionTransport = installTransport();
  });

  afterEach(() => {
    sessionTransport.restore();
  });

  it('no republica en la sede bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      sessionTransport,
      () => publishVenueNews(mockEstablishmentId, makePublishVenueNews2()),
      makeRunLateSessionSwitch(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/news'),
    ).toHaveLength(1);
  });
});
