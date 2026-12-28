import {
  makeHttp200Response,
  mockEstablishmentId,
  makePromotionInput,
  mockPromoId,
  makePromotionInput2,
  makeDiscountCodeInput,
  mockDeactivateDiscountCode,
  makeValidationErrorError,
  makeLongInput,
  makePromotionNameExistsError,
  makePromotionInput3,
  makeDiscountCodeExistsError,
  makePermissionDeniedError,
  makePromotionInput4,
  makeNetworkError,
  makeValidationErrorError2,
  makePromotion,
  makeCode,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  mockEmail2,
  makePromotionInput5,
  makeDiscountCodeInput2,
} from './mocks/discounts.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout } from '../../src/api/client';
import { installTransport } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';
import {
  createDiscountCode,
  createPromotion,
  deactivateDiscountCode,
  discountCodeFormErrors,
  listDiscountCodes,
  listPromotions,
  promotionFormErrors,
  updatePromotion,
} from '../../src/api/discounts';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport(() => (makeHttp200Response()));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('contrato de promociones y códigos', () => {
  it('usa las rutas de la sede para leer y escribir', async () => {
    await listPromotions(mockEstablishmentId);
    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/promotions');

    await createPromotion(mockEstablishmentId, makePromotionInput());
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
    await updatePromotion(mockEstablishmentId, mockPromoId, makePromotionInput2());
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('patch');
    expect(request.url).toBe('/establishments/est-1/promotions/promo-1');
    expect(JSON.parse(request.data as string)).toEqual({ discountCodeId: null });

    await listDiscountCodes(mockEstablishmentId);
    expect(transport.requests.at(-1)!.url).toBe('/establishments/est-1/discount-codes');

    await createDiscountCode(mockEstablishmentId, makeDiscountCodeInput());
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/discount-codes');

    await deactivateDiscountCode(mockEstablishmentId, mockDeactivateDiscountCode);
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/establishments/est-1/discount-codes/code-1/deactivate');
  });

  it('traduce VALIDATION_ERROR a errores por campo', async () => {
    transport.setHandler(() => (makeValidationErrorError()));

    const error = await createPromotion(mockEstablishmentId, { name: makeLongInput() }).catch(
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
    transport.setHandler(() => (makePromotionNameExistsError()));
    const promotionError = await createPromotion(mockEstablishmentId, makePromotionInput3()).catch(
      (failure: unknown) => failure,
    );
    expect(promotionFormErrors(promotionError)).toEqual({
      fields: {
        name: 'Ya existe una promoción con ese nombre en esta sede.',
      },
      formError: null,
    });

    transport.setHandler(() => (makeDiscountCodeExistsError()));
    const codeError = await createDiscountCode(mockEstablishmentId, makeDiscountCodeInput()).catch((failure: unknown) => failure);
    expect(discountCodeFormErrors(codeError)).toEqual({
      fields: { code: 'Ya existe un código con ese nombre en esta sede.' },
      formError: null,
    });
  });

  it('deja en formError lo que no es de un campo', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));
    const forbidden = await createPromotion(mockEstablishmentId, makePromotionInput4()).catch(
      (failure: unknown) => failure,
    );
    expect(promotionFormErrors(forbidden).fields).toEqual({});
    expect(promotionFormErrors(forbidden).formError).toContain('no tiene permiso');

    transport.setHandler(() => (makeNetworkError()));
    const network = await listDiscountCodes(mockEstablishmentId).catch(
      (failure: unknown) => failure,
    );
    expect(discountCodeFormErrors(network)).toEqual({
      fields: {},
      formError:
        'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
    });
  });

  it('ignora detalles inválidos y usa el mensaje por defecto del campo', async () => {
    const { ApiError } = await import('../../src/api/client');
    const error = new ApiError(400, makeValidationErrorError2());

    expect(promotionFormErrors(error)).toEqual({
      fields: { description: 'Revisa este campo con los datos de la sede.' },
      formError: null,
    });
  });
});

describe('promociones y códigos: sesión', () => {
  const promotion = makePromotion();

  const code = makeCode();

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
      if (path === '/auth/logout') return makeHttp204Response();
      if (path === '/establishments/est-1/promotions' && method === 'post') {
        account = 'second';
        await login(mockEmail, mockPassword);
        return { status: 201, data: promotion };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail2, mockPassword);
    try {
      await expect(
        createPromotion(mockEstablishmentId, makePromotionInput5()),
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
      if (path === '/auth/logout') return makeHttp204Response();
      if (path === '/establishments/est-1/discount-codes' && method === 'post') {
        account = 'second';
        await login(mockEmail, mockPassword);
        return { status: 201, data: code };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail2, mockPassword);
    try {
      await expect(
        createDiscountCode(mockEstablishmentId, makeDiscountCodeInput2()),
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
