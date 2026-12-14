/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, login, logout } from './client';
import { PREVIEW_USER } from '../auth/routePreview';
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
} from './news';
import { installTransport, runLateSessionSwitch } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

const publicItem = {
  id: 'news-1',
  establishmentId: 'est-1',
  title: 'Torneo de fin de semana',
  body: 'Inscripciones abiertas.',
  publishedAt: '2026-12-10T10:00:00.000Z',
  endsAt: null,
};

const panelItem = { ...publicItem, authorId: 'user-1' };

function failure(status: number, code: string): ApiError {
  return new ApiError(status, { status, code, message: 'x' });
}

describe('noticias: contrato', () => {
  it('normaliza la noticia pública, que no trae authorId', () => {
    const item = normalizeNewsItem(publicItem);

    expect(item).toEqual(publicItem);
    expect(item).not.toHaveProperty('authorId');
  });

  it('conserva la vigencia y el autor del panel', () => {
    expect(
      normalizeNewsItem({
        ...panelItem,
        endsAt: '2030-01-05T05:00:00.000Z',
      }),
    ).toMatchObject({ authorId: 'user-1', endsAt: '2030-01-05T05:00:00.000Z' });

    expect(normalizeNewsItem({ ...panelItem, endsAt: undefined })?.endsAt).toBeNull();
  });

  it('descarta filas sin id, título, cuerpo o fecha', () => {
    expect(normalizeNewsItem(null)).toBeNull();
    expect(normalizeNewsItem({ ...publicItem, title: undefined })).toBeNull();
    expect(normalizeNewsItem({ ...publicItem, publishedAt: 7 })).toBeNull();
  });

  it('acepta la página con cursor y también un array suelto', () => {
    expect(
      normalizeNewsPage({
        items: [publicItem, { id: 'roto' }],
        nextCursor: 'c-2',
        hasMore: true,
      }),
    ).toEqual({ items: [publicItem], nextCursor: 'c-2', hasMore: true });

    expect(normalizeNewsPage([publicItem])).toEqual({
      items: [publicItem],
      nextCursor: null,
      hasMore: false,
    });
  });

  it('rechaza un listado que no es una página', () => {
    expect(() => normalizeNewsPage({ nope: true })).toThrow(
      /listado de noticias inválido/,
    );
  });
});

describe('noticias: transporte', () => {
  it('consulta las noticias de la sede con limit y cursor', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: { items: [panelItem], nextCursor: null, hasMore: false },
    }));

    const page = await fetchVenueNews('est-1', { limit: 50 });

    expect(page.items).toHaveLength(1);
    expect(transport.requests[0]?.url).toBe('/establishments/est-1/news');
    expect(transport.requests[0]?.params).toEqual({ limit: 50, cursor: undefined });
  });

  it('publica en la sede y devuelve la noticia creada', async () => {
    transport = installTransport(() => ({
      status: 201,
      data: { ...panelItem, title: 'Nueva', body: 'Cuerpo' },
    }));

    const created = await publishVenueNews('est-1', {
      title: 'Nueva',
      body: 'Cuerpo',
    });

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
    transport = installTransport(() => ({
      status: 201,
      data: { ...panelItem, establishmentId: null },
    }));

    await publishGeneralNews({
      title: 'Aviso',
      body: 'Contenido',
      endsAt: '2030-01-05T05:00:00.000Z',
    });

    expect(transport.requests[0]?.url).toBe('/news');
    expect(JSON.parse(String(transport.requests[0]?.data))).toEqual({
      title: 'Aviso',
      body: 'Contenido',
      endsAt: '2030-01-05T05:00:00.000Z',
    });
  });

  it('rechaza una respuesta de alta sin noticia', async () => {
    transport = installTransport(() => ({ status: 201, data: { id: 'x' } }));

    await expect(
      publishVenueNews('est-1', { title: 'Nueva', body: 'Cuerpo' }),
    ).rejects.toThrow(/no devolvió la noticia publicada/);
  });

  it('consulta el feed público sin token y su detalle', async () => {
    transport = installTransport((config) => {
      if (config.url === '/public/news/news-1') {
        return { status: 200, data: publicItem };
      }
      return {
        status: 200,
        data: { items: [publicItem], nextCursor: null, hasMore: false },
      };
    });

    const page = await fetchPublicNews({ limit: 20 });
    const item = await fetchPublicNewsItem('news-1');

    expect(page.items[0]?.id).toBe('news-1');
    expect(item.title).toBe('Torneo de fin de semana');
    expect(transport.requests[0]?.url).toBe('/public/news');
    expect(transport.requests[0]?.headers.Authorization).toBeUndefined();
    expect(transport.requests[1]?.url).toBe('/public/news/news-1');
  });

  it('propaga el 404 del detalle público', async () => {
    transport = installTransport(() => ({
      status: 404,
      data: { status: 404, code: 'NEWS_NOT_FOUND', message: 'No existe.' },
    }));

    await expect(fetchPublicNewsItem('news-x')).rejects.toMatchObject({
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
      if (path === '/auth/logout') return { status: 204 };
      if (path === '/news' && method === 'post') {
        account = 'second';
        await login('second@example.test', 'password');
        return { status: 201, data: { ...panelItem, establishmentId: null } };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login('first@example.test', 'password');
    try {
      await expect(
        publishGeneralNews({ title: 'Aviso', body: 'Contenido' }),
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
        new ApiError(503, {
          status: 503,
          code: 'ERROR',
          message: 'Internal Server Error',
        }),
        'list',
      ),
    ).toBe('El servidor no respondió correctamente. Intenta de nuevo en unos minutos.');
  });

  it('traduce capacidad, sesión y validación', () => {
    expect(newsErrorMessage(failure(403, 'CAPABILITY_DENIED'), 'publish')).toContain(
      'no incluye noticias',
    );
    expect(newsErrorMessage(failure(401, 'UNAUTHENTICATED'), 'list')).toContain(
      'sesión expiró',
    );
    expect(newsErrorMessage(failure(400, 'VALIDATION_ERROR'), 'publish')).toContain(
      'vigencia',
    );
  });
});

describe('noticias: feed general y detalle inválido', () => {
  it('consulta las noticias generales con limit y cursor', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: { items: [panelItem], nextCursor: 'n2', hasMore: true },
    }));

    const page = await fetchGeneralNews({ limit: 10, cursor: 'n1' });

    expect(transport.requests[0].url).toBe('/news');
    expect(transport.requests[0].params).toEqual({ limit: 10, cursor: 'n1' });
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe('n2');
  });

  it('rechaza un detalle público sin los campos mínimos', async () => {
    transport = installTransport(() => ({ status: 200, data: { id: 'news-1' } }));

    await expect(fetchPublicNewsItem('news-1')).rejects.toMatchObject({
      status: 502,
      problem: { code: 'NEWS_CONTRACT_INVALID' },
    });
  });

  it('el detalle público codifica el id en la ruta', async () => {
    transport = installTransport(() => ({ status: 200, data: publicItem }));

    await fetchPublicNewsItem('a/b');

    expect(transport.requests[0].url).toBe('/public/news/a%2Fb');
  });

  it('cada estado del API tiene su frase sin filtrar el 5xx', () => {
    expect(newsErrorMessage(failure(0, 'NETWORK'), 'list')).toContain('conectar');
    expect(newsErrorMessage(failure(401, 'UNAUTHORIZED'), 'list')).toContain(
      'sesión expiró',
    );
    expect(newsErrorMessage(failure(503, 'UNAVAILABLE'), 'list')).toContain(
      'servidor',
    );
    expect(newsErrorMessage(failure(403, 'CAPABILITY_DENIED'), 'publish')).toContain(
      'plan',
    );
    expect(newsErrorMessage(failure(403, 'PERMISSION_DENIED'), 'list')).toContain(
      'leer',
    );
    expect(newsErrorMessage(failure(403, 'PERMISSION_DENIED'), 'publish')).toContain(
      'publicar',
    );
    expect(newsErrorMessage(failure(404, 'NOT_FOUND'), 'list')).toContain(
      'ya no está publicada',
    );
    expect(newsErrorMessage(failure(422, 'VALIDATION_ERROR'), 'publish')).toContain(
      'vigencia',
    );
    expect(newsErrorMessage(failure(418, 'TEAPOT'), 'publish')).toBe(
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
      () => publishVenueNews('est-1', { title: 'Nueva', body: 'Cuerpo' }),
      { url: '/establishments/est-1/news', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/news'),
    ).toHaveLength(1);
  });
});
