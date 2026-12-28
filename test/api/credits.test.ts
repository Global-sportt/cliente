import {
  sampleData,
  apiCredit,
  makeHttp200Items,
  mockId,
  makeHttp204Response,
  makeBlob,
  mockEmail,
  mockPassword,
  mockEstablishmentId,
  makeHttp200Items2,
  makeClosedFetchCredits,
  makeBlob2,
  makeOpenFetchCreditsExport,
  makeHttp200ApiCredit,
  mockRegisterCreditPayment,
  makeRegisterCreditPayment,
  mockRegisterCreditPayment2,
  mockBookingId,
  mockKeyId,
  makeHttp200Response,
  mockCusId,
  makeHttp200Response2,
  makeHttp200Response3,
  mockFetchCustomerProfile,
  makePermissionDeniedError,
  makeClosedFetchCredits2,
  makeOpenFetchCredits,
  makeOpenId,
  makePaidId,
  makeMapApiCredit,
  makeIdAndAmountMinor,
  makeIdAndAmountMinor2,
  makeItemsAndNextCursor,
  makeItemsAndHasMore,
  makeUserIdAndName,
  makeName,
  makeRegisterCreditPayment2,
  mockRegisterCreditPayment3,
  makeRunLateSessionSwitch,
} from './mocks/credits.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout } from '../../src/api/client';
import { PREVIEW_USER } from '../../src/auth/routePreview';
import {
  createCreditFromBooking,
  fetchCredits,
  fetchCreditsExport,
  fetchCustomerProfile,
  mapApiCredit,
  mapApiCreditPage,
  mapApiCustomer,
  registerCreditPayment,
} from '../../src/api/credits';
import type { ApiCreditDto } from '../../src/api/credits';
import { installTransport, runLateSessionSwitch } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport>;

/** Forma real de la API: deudor y cancha anidados, estado `open|paid`. */

describe('créditos API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    // En vitest `import.meta.env.DEV` es true: apagamos el mock para ejercitar
    // el cliente real (sesión, CSRF, mapeo) sobre el transporte simulado.
    vi.stubEnv('VITE_CREDITS_MOCK', '0');
    transport = installTransport(() => (makeHttp200Items()));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('cancela la descarga del XLSX si la sesión se cierra mientras viaja', async () => {
    transport.setHandler(async ({ url }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: mockId }, accessToken: mockId },
        };
      }
      if (path === '/auth/logout') return makeHttp204Response();
      if (path === '/establishments/est-1/credits/export') {
        await logout();
        return { status: 200, data: new Blob(makeBlob()) };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail, mockPassword);
    try {
      await expect(fetchCreditsExport(mockEstablishmentId)).rejects.toMatchObject({
        code: 'SESSION_CHANGED',
      });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/establishments/est-1/credits/export',
        '/auth/logout',
      ]);
    } finally {
      await logout();
    }
  });

  it('mapea el deudor anidado y el estado paid a cerrado', () => {
    const mapped = mapApiCredit(apiCredit);
    expect(mapped).toMatchObject({
      id: 'cr-1',
      customerId: 'cus-1',
      debtorNationalId: '1020304050',
      customerName: 'Ana Pérez',
      spaceId: 'space-1',
      spaceName: 'Cancha Norte',
      bookingId: 'bk-1',
      status: 'closed',
      balanceMinor: '0',
    });
  });

  it('deriva el abono completo del acumulado, del más antiguo al más nuevo', () => {
    const mapped = mapApiCredit(apiCredit);
    expect(mapped.payments.map((payment) => [payment.id, payment.settlesBalance])).toEqual([
      ['pay-1', false],
      ['pay-2', true],
    ]);
    expect(mapped.payments[1].method).toBe('transfer');
  });

  it('consulta con los parámetros que exige la API y arma el resumen', async () => {
    transport.setHandler(() => (makeHttp200Items2()));

    const page = await fetchCredits(mockEstablishmentId, makeClosedFetchCredits());

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/credits');
    expect(request.params).toEqual({
      limit: 25,
      cursor: 'cur-1',
      status: 'paid',
      nationalId: '1020',
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBe('cur-2');
    expect(page.summary).toMatchObject({ count: 1, closedCount: 1, balanceMinor: '0' });
  });

  it('descarga el XLSX que arma la API con el filtro, sin paginar en el cliente', async () => {
    const blob = new Blob(makeBlob(), makeBlob2());
    transport.setHandler(() => ({ status: 200, data: blob }));

    const result = await fetchCreditsExport(mockEstablishmentId, makeOpenFetchCreditsExport());

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/credits/export');
    expect(request.responseType).toBe('blob');
    // El endpoint ignora limit y cursor: el portal no recorta la cartera.
    expect(request.params).toEqual({
      status: 'open',
      nationalId: '1020',
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(result).toBeInstanceOf(Blob);
  });

  it('envía el abono en unidades menores numéricas y el método que espera la API', async () => {
    transport.setHandler(() => (makeHttp200ApiCredit()));

    await registerCreditPayment(
      mockEstablishmentId,
      mockRegisterCreditPayment,
      makeRegisterCreditPayment(),
      mockRegisterCreditPayment2,
    );

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/credits/cr-1/payments');
    expect(request.headers?.['Idempotency-Key']).toBe('key-1');
    expect(request.data).toBe('{"amountMinor":5000000,"paymentMethod":"cash","note":"Caja"}');
  });

  it('crea el crédito desde la reserva: el total nunca viaja desde el portal', async () => {
    transport.setHandler(() => (makeHttp200ApiCredit()));

    await createCreditFromBooking(mockEstablishmentId, mockBookingId, mockKeyId);

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/credits');
    expect(request.headers?.['Idempotency-Key']).toBe('key-2');
    expect(request.data).toBe('{"bookingId":"bk-1"}');
  });

  it('lee la ficha del cliente del listado real de la sede y usa avatarUrl', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    const profile = await fetchCustomerProfile(mockEstablishmentId, mockCusId);

    const request = transport.requests.at(-1)!;
    // Único endpoint real: el listado de clientes de la sede, no un detalle inventado.
    expect(request.method).toBe('get');
    expect(request.url).toBe('/establishments/est-1/customers');
    expect(request.params).toMatchObject({ limit: 100 });
    expect(profile).toMatchObject({
      id: 'cus-1',
      displayName: 'Ana Pérez',
      email: 'ana@example.test',
      phone: '+57 300 111 2233',
      photoUrl: 'https://cdn.example.test/ana.jpg',
      // La sede no recibe ni edita la edad: el listado no trae fecha de nacimiento.
      birthDate: null,
    });
  });

  it('lee la fecha de nacimiento cuando el contrato la incluye', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    const profile = await fetchCustomerProfile(mockEstablishmentId, mockCusId);

    // La fecha viaja como instante: la ficha sólo usa el día calendario.
    expect(profile.birthDate).toBe('1990-05-20');
    expect(profile.nationalId).toBe('1012345678');
  });

  it('responde 404 si el deudor no aparece en el listado de la sede', async () => {
    transport.setHandler(() => (makeHttp200Response3()));

    await expect(fetchCustomerProfile(mockEstablishmentId, mockFetchCustomerProfile)).rejects.toMatchObject({
      status: 404,
      code: 'CUSTOMER_NOT_FOUND',
    });
  });

  it('propaga el 403 de la API al pedir la cartera', async () => {
    transport.setHandler(() => (makePermissionDeniedError()));

    await expect(fetchCredits(mockEstablishmentId)).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });
  });

  it('envía cursor, estado, cédula y rango con los nombres del contrato', async () => {
    transport.setHandler(() => (makeHttp200Items()));

    await fetchCredits(mockEstablishmentId, makeClosedFetchCredits2());
    expect(transport.requests.at(-1)!.params).toEqual({
      limit: 25,
      cursor: 'cur-2',
      status: 'paid',
      nationalId: '1020304050',
      from: '2026-12-01',
      to: '2026-12-31',
    });

    await fetchCredits(mockEstablishmentId, makeOpenFetchCredits());
    expect(transport.requests.at(-1)!.params).toEqual({
      limit: 50,
      status: 'open',
    });
  });

  it('tolera un listado que no es un arreglo al armar la ficha', async () => {
    transport.setHandler(() => (makeHttp200Items()));

    await expect(fetchCustomerProfile(mockEstablishmentId, mockCusId)).rejects.toMatchObject({
      status: 404,
      code: 'CUSTOMER_NOT_FOUND',
    });
  });
});

describe('créditos · mapeo tolerante', () => {
  it('rellena los valores por defecto de un crédito sin anidar', () => {
    const mapped = mapApiCredit(makeOpenId() as unknown as ApiCreditDto);

    expect(mapped).toMatchObject({
      customerId: 'cus-2',
      debtorNationalId: '990111',
      spaceName: 'Cancha 2',
      bookingId: null,
      // Sin `paidMinor` ni `balanceMinor` se derivan del total y los abonos.
      totalMinor: '5000000',
      paidMinor: '0',
      balanceMinor: '5000000',
      status: 'open',
      closedAt: null,
      payments: [],
    });
  });

  it('traduce valores monetarios inválidos a cero en lugar de fallar', () => {
    const mapped = mapApiCredit(makePaidId() as unknown as ApiCreditDto);

    expect(mapped.totalMinor).toBe('0');
    expect(mapped.paidMinor).toBe('0');
    // Un saldo negativo se publica como cero.
    expect(mapped.balanceMinor).toBe('0');
    expect(mapped.customerId).toBe('');
    expect(mapped.spaceName).toBe('Cancha');
    expect(mapped.status).toBe('closed');
    expect(mapped.payments[0]).toMatchObject({
      amountMinor: '0',
      method: 'cash',
      note: null,
      createdByUserId: null,
      settlesBalance: false,
    });
    expect(Number.isNaN(Date.parse(mapped.payments[0].createdAt))).toBe(false);
  });

  it('conserva el abono cuando la API ya no conoce a su autor', () => {
    const mapped = mapApiCredit(makeMapApiCredit());

    expect(mapped.payments).toHaveLength(1);
    expect(mapped.payments[0].createdByUserId).toBeNull();
    // El cobro sigue contando para el saldo aunque su autor ya no exista.
    expect(mapped.paidMinor).toBe('9000000');
  });

  it('deriva settlesBalance sólo del abono que alcanza el total', () => {
    const mapped = mapApiCredit({
      ...apiCredit,
      paidMinor: undefined,
      balanceMinor: undefined,
      payments: [
        // Sin `paidAt` ni `createdAt`: el orden cae en el acumulado.
        makeIdAndAmountMinor() as never,
        makeIdAndAmountMinor2() as never,
      ],
    } as ApiCreditDto);

    expect(mapped.paidMinor).toBe('9000000');
    // Sin fechas útiles el orden es el del listado: el último abono cierra.
    expect(mapped.payments.map((payment) => [payment.id, payment.settlesBalance])).toEqual([
      ['p-2', false],
      ['p-1', true],
    ]);
  });

  it('arma la página con cursor, hasMore y resumen', () => {
    const page = mapApiCreditPage(makeItemsAndNextCursor() as never);

    expect(page.nextCursor).toBe('cur-9');
    expect(page.hasMore).toBe(true);
    expect(page.summary).toMatchObject({ count: 1, closedCount: 1, openCount: 0 });

    const empty = mapApiCreditPage(makeItemsAndHasMore() as never);
    expect(empty.nextCursor).toBeNull();
    expect(empty.hasMore).toBe(false);
    expect(empty.summary).toMatchObject({ count: 0, totalMinor: '0' });
  });

  it('acepta las variantes de nombre del cliente de la ficha', () => {
    expect(
      mapApiCustomer(makeUserIdAndName() as never, sampleData.fallback),
    ).toMatchObject({ id: 'cus-9', displayName: 'Luis', email: '', photoUrl: null, birthDate: null });

    expect(mapApiCustomer(makeName() as never, sampleData.fallback)).toMatchObject({
      id: 'fallback',
      displayName: null,
      nationalId: null,
    });
  });
});

describe('créditos: sesión que inició el cobro', () => {
  let sessionTransport: ReturnType<typeof installTransport>;

  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    // En vitest `import.meta.env.DEV` es true: apagamos el mock para ejercitar
    // el cliente real sobre el transporte simulado.
    vi.stubEnv('VITE_CREDITS_MOCK', '0');
    sessionTransport = installTransport();
  });

  afterEach(() => {
    sessionTransport.restore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('no reenvía el pago del crédito bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      sessionTransport,
      () =>
        registerCreditPayment(
          mockEstablishmentId,
          mockRegisterCreditPayment,
          makeRegisterCreditPayment2(),
          mockRegisterCreditPayment3,
        ),
      makeRunLateSessionSwitch(),
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/credits/cr-1/payments'),
    ).toHaveLength(1);
  });
});

