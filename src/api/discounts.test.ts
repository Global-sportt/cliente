import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout } from './client';
import { installTransport } from './testTransport';
import { PREVIEW_USER } from '../auth/routePreview';
import {
  createDiscountCode,
  createPromotion,
  deactivateDiscountCode,
  discountCodeFormErrors,
  listDiscountCodes,
  listPromotions,
  promotionFormErrors,
  updatePromotion,
} from './discounts';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport(() => ({ status: 200, data: [] }));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('contrato de promociones y códigos', () => {
  it('usa las rutas de la sede para leer y escribir', async () => {
    await listPromotions('est-1');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/promotions');

    await createPromotion('est-1', {
      name: 'Noche de fútbol',
      discountCodeId: 'code-1',
      startsAt: '2026-12-05T05:00:00.000Z',
      endsAt: '2026-12-21T04:59:59.999Z',
    });
    let request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/promotions');
    expect(JSON.parse(request.data as string)).toEqual({
      name: 'Noche de fútbol',
      discountCodeId: 'code-1',
      startsAt: '2026-12-05T05:00:00.000Z',
      endsAt: '2026-12-21T04:59:59.999Z',
    });

    // null desasocia el código; la API lo documenta así en el PATCH.
    await updatePromotion('est-1', 'promo-1', { discountCodeId: null });
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('patch');
    expect(request.url).toBe('/establishments/est-1/promotions/promo-1');
    expect(JSON.parse(request.data as string)).toEqual({ discountCodeId: null });

    await listDiscountCodes('est-1');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/discount-codes');

    await createDiscountCode('est-1', {
      code: 'VERANO10',
      percentage: 10,
      validFrom: '2026-12-05T05:00:00.000Z',
      validUntil: '2027-01-31T04:59:59.999Z',
    });
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/discount-codes');

    await deactivateDiscountCode('est-1', 'code-1');
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/discount-codes/code-1/deactivate');
  });

  it('traduce VALIDATION_ERROR a errores por campo', async () => {
    transport.setHandler(() => ({
      status: 400,
      data: {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'La petición contiene datos inválidos.',
        details: [
          { field: 'name', constraints: ['too long'] },
          { field: 'discountCodeId', constraints: ['sameEstablishment'] },
        ],
      },
    }));

    const error = await createPromotion('est-1', { name: 'x'.repeat(81) }).catch(
      (failure: unknown) => failure,
    );
    expect(promotionFormErrors(error)).toEqual({
      fields: {
        name: 'too long',
        codeId: 'sameEstablishment',
      },
      formError: null,
    });
  });

  it('mapea los códigos de conflicto al campo que el dueño corrige', async () => {
    transport.setHandler(() => ({
      status: 409,
      data: {
        status: 409,
        code: 'PROMOTION_NAME_EXISTS',
        message: 'La promoción Noche de fútbol ya existe en esta sede.',
      },
    }));
    const promotionError = await createPromotion('est-1', { name: 'Noche de fútbol' }).catch(
      (failure: unknown) => failure,
    );
    expect(promotionFormErrors(promotionError)).toEqual({
      fields: {
        name: 'Ya existe una promoción con ese nombre en esta sede.',
      },
      formError: null,
    });

    transport.setHandler(() => ({
      status: 409,
      data: {
        status: 409,
        code: 'DISCOUNT_CODE_EXISTS',
        message: 'El código VERANO10 ya existe en esta sede.',
      },
    }));
    const codeError = await createDiscountCode('est-1', {
      code: 'VERANO10',
      percentage: 10,
      validFrom: '2026-12-05T05:00:00.000Z',
      validUntil: '2027-01-31T04:59:59.999Z',
    }).catch((failure: unknown) => failure);
    expect(discountCodeFormErrors(codeError)).toEqual({
      fields: { code: 'Ya existe un código con ese nombre en esta sede.' },
      formError: null,
    });
  });

  it('deja en formError lo que no es de un campo', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: {
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'Sin permiso price:manage.',
      },
    }));
    const forbidden = await createPromotion('est-1', { name: 'Noche' }).catch(
      (failure: unknown) => failure,
    );
    expect(promotionFormErrors(forbidden).fields).toEqual({});
    expect(promotionFormErrors(forbidden).formError).toContain('no tiene permiso');

    transport.setHandler(() => ({ error: 'network' }));
    const network = await listDiscountCodes('est-1').catch(
      (failure: unknown) => failure,
    );
    expect(discountCodeFormErrors(network)).toEqual({
      fields: {},
      formError:
        'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
    });
  });

  it('ignora detalles inválidos y usa el mensaje por defecto del campo', async () => {
    const { ApiError } = await import('./client');
    const error = new ApiError(400, {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Datos inválidos',
      details: [
        null,
        { field: 42 },
        { field: 'desconocido', constraints: ['x'] },
        { field: 'description' },
      ],
    });

    expect(promotionFormErrors(error)).toEqual({
      fields: { description: 'Revisa este campo con los datos de la sede.' },
      formError: null,
    });
  });
});

describe('promociones y códigos: sesión', () => {
  const promotion = {
    id: 'promo-1',
    establishmentId: 'est-1',
    name: 'Noche de fútbol',
    description: null,
    active: true,
    startsAt: '2026-12-05T05:00:00.000Z',
    endsAt: '2026-12-21T04:59:59.999Z',
    space: null,
    discountCode: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };

  const code = {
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

  it('descarta la promoción si la cuenta cambia mientras la API responde', async () => {
    let account = 'first';
    transport.setHandler(async ({ url, method }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: account }, accessToken: account },
        };
      }
      if (path === '/auth/logout') return { status: 204 };
      if (path === '/establishments/est-1/promotions' && method === 'post') {
        account = 'second';
        await login('second@example.test', 'password');
        return { status: 201, data: promotion };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login('first@example.test', 'password');
    try {
      await expect(
        createPromotion('est-1', {
          name: 'Noche de fútbol',
          startsAt: '2026-12-05T05:00:00.000Z',
          endsAt: '2026-12-21T04:59:59.999Z',
        }),
      ).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/establishments/est-1/promotions',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });

  it('descarta el código si la cuenta cambia mientras la API responde', async () => {
    let account = 'first';
    transport.setHandler(async ({ url, method }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: account }, accessToken: account },
        };
      }
      if (path === '/auth/logout') return { status: 204 };
      if (path === '/establishments/est-1/discount-codes' && method === 'post') {
        account = 'second';
        await login('second@example.test', 'password');
        return { status: 201, data: code };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login('first@example.test', 'password');
    try {
      await expect(
        createDiscountCode('est-1', {
          code: 'VERANO10',
          percentage: 10,
          validFrom: '2026-12-01T05:00:00.000Z',
          validUntil: '2027-01-31T04:59:59.999Z',
        }),
      ).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/establishments/est-1/discount-codes',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });
});
