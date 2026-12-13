import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCreditFromBooking,
  fetchCredits,
  fetchCreditsExport,
  fetchCustomerProfile,
  mapApiCredit,
  registerCreditPayment,
} from './credits';
import type { ApiCreditDto } from './credits';
import { installTransport } from './testTransport';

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
});
