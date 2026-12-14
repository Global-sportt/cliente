import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout } from './client';
import { PREVIEW_USER } from '../auth/routePreview';
import {
  createCreditFromBooking,
  fetchCredits,
  fetchCreditsExport,
  fetchCustomerProfile,
  mapApiCredit,
  mapApiCreditPage,
  mapApiCustomer,
  registerCreditPayment,
} from './credits';
import type { ApiCreditDto } from './credits';
import { installTransport, runLateSessionSwitch } from './testTransport';

let transport: ReturnType<typeof installTransport>;

/** Forma real de la API: deudor y cancha anidados, estado `open|paid`. */
const apiCredit: ApiCreditDto = {
  id: 'cr-1',
  establishmentId: 'est-1',
  bookingId: 'bk-1',
  bookingPublicCode: 'R-77',
  debtor: { userId: 'cus-1', name: 'Ana Pérez', nationalId: '1020304050' },
  space: { id: 'space-1', name: 'Cancha Norte' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  totalMinor: '9000000',
  paidMinor: '9000000',
  balanceMinor: '0',
  currency: 'COP',
  status: 'paid',
  createdAt: '2026-12-01T12:00:00.000Z',
  closedAt: '2026-12-04T18:00:00.000Z',
  payments: [
    {
      id: 'pay-2',
      amountMinor: '6000000',
      paymentMethod: 'transfer',
      paidAt: '2026-12-04T16:00:00.000Z',
      note: 'Saldo final',
      createdByUserId: 'user-1',
    },
    {
      id: 'pay-1',
      amountMinor: '3000000',
      paymentMethod: 'cash',
      paidAt: '2026-12-02T16:00:00.000Z',
      note: null,
      createdByUserId: 'user-1',
    },
  ],
};

describe('créditos API', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    // En vitest `import.meta.env.DEV` es true: apagamos el mock para ejercitar
    // el cliente real (sesión, CSRF, mapeo) sobre el transporte simulado.
    vi.stubEnv('VITE_CREDITS_MOCK', '0');
    transport = installTransport(() => ({ status: 200, data: { items: [] } }));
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
          data: { user: { ...PREVIEW_USER, id: 'first' }, accessToken: 'first' },
        };
      }
      if (path === '/auth/logout') return { status: 204 };
      if (path === '/establishments/est-1/credits/export') {
        await logout();
        return { status: 200, data: new Blob(['xlsx']) };
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login('first@example.test', 'password');
    try {
      await expect(fetchCreditsExport('est-1')).rejects.toMatchObject({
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
    transport.setHandler(() => ({
      status: 200,
      data: { items: [apiCredit], nextCursor: 'cur-2', hasMore: true },
    }));

    const page = await fetchCredits('est-1', {
      nationalId: '1020',
      createdFrom: '2026-12-01',
      createdTo: '2026-12-31',
      status: 'closed',
      limit: 25,
      cursor: 'cur-1',
    });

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
    const blob = new Blob(['xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    transport.setHandler(() => ({ status: 200, data: blob }));

    const result = await fetchCreditsExport('est-1', {
      nationalId: '1020',
      createdFrom: '2026-12-01',
      createdTo: '2026-12-31',
      status: 'open',
    });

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
    transport.setHandler(() => ({ status: 200, data: apiCredit }));

    await registerCreditPayment(
      'est-1',
      'cr-1',
      { amountMinor: '5000000', method: 'cash', note: 'Caja' },
      'key-1',
    );

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/credits/cr-1/payments');
    expect(request.headers?.['Idempotency-Key']).toBe('key-1');
    expect(request.data).toBe('{"amountMinor":5000000,"paymentMethod":"cash","note":"Caja"}');
  });

  it('crea el crédito desde la reserva: el total nunca viaja desde el portal', async () => {
    transport.setHandler(() => ({ status: 200, data: apiCredit }));

    await createCreditFromBooking('est-1', 'bk-1', 'key-2');

    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/est-1/credits');
    expect(request.headers?.['Idempotency-Key']).toBe('key-2');
    expect(request.data).toBe('{"bookingId":"bk-1"}');
  });

  it('lee la ficha del cliente del listado real de la sede y usa avatarUrl', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: [
        {
          id: 'cus-0',
          displayName: 'Otro cliente',
          email: 'otro@example.test',
          phone: null,
          avatarUrl: null,
          bookingsCount: 1,
          lastBookingAt: '2026-12-01T12:00:00.000Z',
        },
        {
          id: 'cus-1',
          displayName: 'Ana Pérez',
          email: 'ana@example.test',
          phone: '+57 300 111 2233',
          avatarUrl: 'https://cdn.example.test/ana.jpg',
          bookingsCount: 3,
          lastBookingAt: '2026-12-05T12:00:00.000Z',
        },
      ],
    }));

    const profile = await fetchCustomerProfile('est-1', 'cus-1');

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
    transport.setHandler(() => ({
      status: 200,
      data: [
        {
          id: 'cus-1',
          displayName: 'Ana Pérez',
          email: 'ana@example.test',
          phone: null,
          nationalId: '1012345678',
          birthDate: '1990-05-20T00:00:00.000Z',
          avatarUrl: null,
          bookingsCount: 1,
          lastBookingAt: '2026-12-05T12:00:00.000Z',
        },
      ],
    }));

    const profile = await fetchCustomerProfile('est-1', 'cus-1');

    // La fecha viaja como instante: la ficha sólo usa el día calendario.
    expect(profile.birthDate).toBe('1990-05-20');
    expect(profile.nationalId).toBe('1012345678');
  });

  it('responde 404 si el deudor no aparece en el listado de la sede', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await expect(fetchCustomerProfile('est-1', 'cus-x')).rejects.toMatchObject({
      status: 404,
      code: 'CUSTOMER_NOT_FOUND',
    });
  });

  it('propaga el 403 de la API al pedir la cartera', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'Sin permiso' },
    }));

    await expect(fetchCredits('est-1')).rejects.toMatchObject({
      status: 403,
      code: 'PERMISSION_DENIED',
    });
  });

  it('envía cursor, estado, cédula y rango con los nombres del contrato', async () => {
    transport.setHandler(() => ({ status: 200, data: { items: [] } }));

    await fetchCredits('est-1', {
      limit: 25,
      cursor: 'cur-2',
      status: 'closed',
      nationalId: '1020304050',
      createdFrom: '2026-12-01',
      createdTo: '2026-12-31',
    });
    expect(transport.requests.at(-1)!.params).toEqual({
      limit: 25,
      cursor: 'cur-2',
      status: 'paid',
      nationalId: '1020304050',
      from: '2026-12-01',
      to: '2026-12-31',
    });

    await fetchCredits('est-1', { status: 'open' });
    expect(transport.requests.at(-1)!.params).toEqual({
      limit: 50,
      status: 'open',
    });
  });

  it('tolera un listado que no es un arreglo al armar la ficha', async () => {
    transport.setHandler(() => ({ status: 200, data: { items: [] } }));

    await expect(fetchCustomerProfile('est-1', 'cus-1')).rejects.toMatchObject({
      status: 404,
      code: 'CUSTOMER_NOT_FOUND',
    });
  });
});

describe('créditos · mapeo tolerante', () => {
  it('rellena los valores por defecto de un crédito sin anidar', () => {
    const mapped = mapApiCredit({
      id: 'cr-2',
      establishmentId: 'est-1',
      customerId: 'cus-2',
      debtorNationalId: '990111',
      customerName: null,
      spaceId: 'sp-2',
      spaceName: 'Cancha 2',
      startsAt: '2026-11-01T10:00:00.000Z',
      endsAt: '2026-11-01T11:00:00.000Z',
      totalMinor: 5000000,
      currency: 'COP',
      status: 'open',
      createdAt: '2026-11-01T09:00:00.000Z',
    } as unknown as ApiCreditDto);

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
    const mapped = mapApiCredit({
      id: 'cr-3',
      establishmentId: 'est-1',
      debtor: {},
      space: {},
      startsAt: '2026-11-01T10:00:00.000Z',
      endsAt: '2026-11-01T11:00:00.000Z',
      totalMinor: 'no-es-numero',
      paidMinor: 'tampoco',
      balanceMinor: '-1',
      currency: 'COP',
      status: 'paid',
      createdAt: '2026-11-01T09:00:00.000Z',
      payments: [
        {
          id: 'pay-x',
          amountMinor: 'abc',
          // Sin método ni fechas: se asume efectivo y la fecha del listado.
          note: null,
        },
      ],
    } as unknown as ApiCreditDto);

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
    const mapped = mapApiCredit({
      ...apiCredit,
      payments: [
        {
          id: 'pay-deleted',
          amountMinor: '9000000',
          paymentMethod: 'cash',
          paidAt: '2026-12-04T16:00:00.000Z',
          note: null,
          // `SET NULL` en la API: la cuenta del autor se eliminó y el abono sigue.
          createdByUserId: null,
        },
      ],
    });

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
        { id: 'p-2', amountMinor: '4000000', method: 'transfer', paidAt: undefined } as never,
        { id: 'p-1', amountMinor: '5000000', method: 'cash', createdAt: undefined } as never,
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
    const page = mapApiCreditPage({
      items: [apiCredit],
      nextCursor: 'cur-9',
    } as never);

    expect(page.nextCursor).toBe('cur-9');
    expect(page.hasMore).toBe(true);
    expect(page.summary).toMatchObject({ count: 1, closedCount: 1, openCount: 0 });

    const empty = mapApiCreditPage({ items: [], hasMore: false } as never);
    expect(empty.nextCursor).toBeNull();
    expect(empty.hasMore).toBe(false);
    expect(empty.summary).toMatchObject({ count: 0, totalMinor: '0' });
  });

  it('acepta las variantes de nombre del cliente de la ficha', () => {
    expect(
      mapApiCustomer({ userId: 'cus-9', name: 'Luis' } as never, 'fallback'),
    ).toMatchObject({ id: 'cus-9', displayName: 'Luis', email: '', photoUrl: null, birthDate: null });

    expect(mapApiCustomer({ name: null } as never, 'fallback')).toMatchObject({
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
          'est-1',
          'cr-1',
          { amountMinor: '1000', method: 'cash' },
          'idem-1',
        ),
      { url: '/establishments/est-1/credits/cr-1/payments', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/establishments/est-1/credits/cr-1/payments'),
    ).toHaveLength(1);
  });
});

