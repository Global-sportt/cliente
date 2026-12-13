import type {
  Credit,
  CreditListPage,
  CreditListQuery,
  CreditPayment,
  CreditPaymentMethod,
  CreditSummary,
  CustomerProfile,
  RegisterCreditPaymentInput,
} from '../api/credits';
import { summarizeCredits } from '../credits/creditModel';
import { digitsOnly } from '../lib/digits';

/**
 * Datos de demostración del módulo de créditos.
 *
 * Solo se activa en desarrollo (`VITE_CREDITS_MOCK=0` lo apaga), igual que el
 * flujo de pagos: permite recorrer la cartera, los abonos y la foto sin una
 * API local. La foto y los abonos sobreviven a la recarga con localStorage.
 */
export const creditsMockEnabled = (): boolean => {
  if (!import.meta.env.DEV) return false;
  const flag = import.meta.env.VITE_CREDITS_MOCK;
  return flag !== '0' && flag !== 'false' && flag !== 'off';
};

const STORAGE_PREFIX = 'reservas:credits-mock:v1:';
const memory = new Map<string, MockState>();

interface MockState {
  customers: CustomerProfile[];
  credits: Credit[];
}

function storageKey(establishmentId: string): string {
  return `${STORAGE_PREFIX}${establishmentId}`;
}

function at(daysFromNow: number, hour: number, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function seed(establishmentId: string): MockState {
  const customers: CustomerProfile[] = [
    {
      id: 'mock-customer-ana',
      displayName: 'Ana Pérez',
      email: 'ana.perez@example.test',
      phone: '+57 300 111 2233',
      nationalId: '1000123456',
      birthDate: '1990-04-18',
      photoUrl: null,
      createdAt: at(-120, 10),
    },
    {
      id: 'mock-customer-carlos',
      displayName: 'Carlos Ruiz',
      email: 'carlos.ruiz@example.test',
      phone: null,
      nationalId: '79543210',
      birthDate: null,
      photoUrl: null,
      createdAt: at(-90, 11),
    },
    {
      id: 'mock-customer-marta',
      displayName: 'Marta Gómez',
      email: 'marta.gomez@example.test',
      phone: '+57 301 555 8899',
      nationalId: '53123456',
      birthDate: '1985-11-02',
      photoUrl: null,
      createdAt: at(-60, 9),
    },
  ];

  const credits: Credit[] = [
    makeCredit({
      id: 'mock-credit-1',
      establishmentId,
      customer: customers[0],
      spaceId: 'mock-space-norte',
      spaceName: 'Cancha Norte',
      totalMinor: '9000000',
      startsAt: at(1, 18),
      endsAt: at(1, 19, 30),
      createdAt: at(-3, 12),
      payments: [
        {
          id: 'mock-payment-1',
          creditId: 'mock-credit-1',
          amountMinor: '3000000',
          method: 'cash',
          settlesBalance: false,
          note: 'Abono inicial en efectivo',
          createdAt: at(-2, 16),
          createdByUserId: 'mock-user-owner',
        },
      ],
    }),
    makeCredit({
      id: 'mock-credit-2',
      establishmentId,
      customer: customers[1],
      spaceId: 'mock-space-sur',
      spaceName: 'Cancha Sur',
      totalMinor: '4500000',
      startsAt: at(2, 20),
      endsAt: at(2, 21),
      createdAt: at(-5, 15),
      payments: [
        {
          id: 'mock-payment-2',
          creditId: 'mock-credit-2',
          amountMinor: '4500000',
          method: 'transfer',
          settlesBalance: true,
          note: 'Pago completo por transferencia',
          createdAt: at(-4, 10),
          createdByUserId: 'mock-user-owner',
        },
      ],
    }),
    makeCredit({
      id: 'mock-credit-3',
      establishmentId,
      customer: customers[2],
      spaceId: 'mock-space-norte',
      spaceName: 'Cancha Norte',
      totalMinor: '12000000',
      startsAt: at(-10, 17),
      endsAt: at(-10, 18, 30),
      createdAt: at(-12, 9),
      closedAt: at(-9, 18),
      payments: [
        {
          id: 'mock-payment-3',
          creditId: 'mock-credit-3',
          amountMinor: '6000000',
          method: 'cash',
          settlesBalance: false,
          note: null,
          createdAt: at(-11, 12),
          createdByUserId: 'mock-user-owner',
        },
        {
          id: 'mock-payment-4',
          creditId: 'mock-credit-3',
          amountMinor: '6000000',
          method: 'card',
          settlesBalance: true,
          note: null,
          createdAt: at(-9, 17),
          createdByUserId: 'mock-user-owner',
        },
      ],
    }),
    makeCredit({
      id: 'mock-credit-4',
      establishmentId,
      customer: customers[0],
      spaceId: 'mock-space-sur',
      spaceName: 'Cancha Sur',
      totalMinor: '6000000',
      startsAt: at(4, 16),
      endsAt: at(4, 17, 30),
      createdAt: at(-1, 14),
      payments: [],
    }),
  ];

  return { customers, credits };
}

function makeCredit(input: {
  id: string;
  establishmentId: string;
  customer: CustomerProfile;
  spaceId: string;
  spaceName: string;
  bookingId?: string | null;
  totalMinor: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  closedAt?: string;
  payments: CreditPayment[];
}): Credit {
  const paid = input.payments.reduce(
    (total, payment) => total + BigInt(payment.amountMinor),
    0n,
  );
  const total = BigInt(input.totalMinor);
  return {
    id: input.id,
    establishmentId: input.establishmentId,
    customerId: input.customer.id,
    debtorNationalId: input.customer.nationalId ?? '',
    customerName: input.customer.displayName,
    spaceId: input.spaceId,
    spaceName: input.spaceName,
    bookingId: input.bookingId ?? null,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    totalMinor: input.totalMinor,
    paidMinor: paid.toString(),
    balanceMinor: (total - paid).toString(),
    currency: 'COP',
    status: input.closedAt ? 'closed' : 'open',
    createdAt: input.createdAt,
    closedAt: input.closedAt ?? null,
    payments: input.payments,
  };
}

function load(establishmentId: string): MockState {
  const cached = memory.get(establishmentId);
  if (cached) return cached;

  let state = seed(establishmentId);
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey(establishmentId));
      if (raw) state = JSON.parse(raw) as MockState;
    } catch {
      // Un almacenamiento lleno o corrupto no debe romper la demo.
    }
  }
  memory.set(establishmentId, state);
  return state;
}

function save(establishmentId: string, state: MockState): void {
  memory.set(establishmentId, state);
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey(establishmentId), JSON.stringify(state));
  } catch {
    // La demo sigue en memoria; el fallo de cuota no es accionable.
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fail(code: string, message: string): Error {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function summaryOf(credits: readonly Credit[]): CreditSummary {
  return summarizeCredits(credits);
}

function matchesQuery(credit: Credit, query: CreditListQuery): boolean {
  if (query.status && credit.status !== query.status) return false;
  if (query.nationalId) {
    const document = digitsOnly(credit.debtorNationalId, 12);
    if (!document.includes(digitsOnly(query.nationalId, 12))) return false;
  }
  const createdDay = credit.createdAt.slice(0, 10);
  if (query.createdFrom && createdDay < query.createdFrom) return false;
  if (query.createdTo && createdDay > query.createdTo) return false;
  return true;
}

export async function mockFetchCredits(
  establishmentId: string,
  query: CreditListQuery = {},
): Promise<CreditListPage> {
  const state = load(establishmentId);
  const filtered = state.credits
    .filter((credit) => matchesQuery(credit, query))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
  const start = query.cursor ? Number(query.cursor) : 0;
  const safeStart = Number.isFinite(start) && start >= 0 ? start : 0;
  const items = filtered.slice(safeStart, safeStart + limit);
  const hasMore = safeStart + limit < filtered.length;

  return clone({
    items,
    nextCursor: hasMore ? String(safeStart + limit) : null,
    hasMore,
    summary: summaryOf(filtered),
  });
}

export async function mockFetchCredit(
  establishmentId: string,
  creditId: string,
): Promise<Credit> {
  const credit = load(establishmentId).credits.find((item) => item.id === creditId);
  if (!credit) throw fail('CREDIT_NOT_FOUND', 'El crédito ya no existe en esta sede.');
  return clone(credit);
}

/**
 * Reservas de la demo que pueden convertirse en cuenta por cobrar. La API
 * deriva el total de la reserva, así que el mock tampoco lo recibe del cliente.
 */
function eligibleBooking(bookingId: string) {
  const bookings = [
    {
      id: 'mock-booking-1',
      customerId: 'mock-customer-ana',
      spaceId: 'mock-space-norte',
      spaceName: 'Cancha Norte',
      totalMinor: '7500000',
      startsAt: at(6, 19),
      endsAt: at(6, 20, 30),
    },
    {
      id: 'mock-booking-2',
      customerId: 'mock-customer-carlos',
      spaceId: 'mock-space-sur',
      spaceName: 'Cancha Sur',
      totalMinor: '5000000',
      startsAt: at(7, 18),
      endsAt: at(7, 19),
    },
  ];
  return bookings.find((booking) => booking.id === bookingId) ?? null;
}

export async function mockCreateCredit(
  establishmentId: string,
  bookingId: string,
): Promise<Credit> {
  const state = load(establishmentId);
  const booking = eligibleBooking(bookingId);
  if (!booking) {
    throw fail(
      'CREDIT_BOOKING_NOT_ELIGIBLE',
      'La reserva no existe o no admite crédito en esta sede.',
    );
  }

  const existing = state.credits.find((item) => item.bookingId === bookingId);
  if (existing) return clone(existing);

  const customer = state.customers.find((item) => item.id === booking.customerId);
  if (!customer) throw fail('CUSTOMER_NOT_FOUND', 'El cliente de la reserva no existe en esta sede.');

  const credit = makeCredit({
    id: `mock-credit-${Date.now()}`,
    establishmentId,
    customer,
    spaceId: booking.spaceId,
    spaceName: booking.spaceName,
    bookingId,
    totalMinor: booking.totalMinor,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    createdAt: new Date().toISOString(),
    payments: [],
  });
  state.credits.push(credit);
  save(establishmentId, state);
  return clone(credit);
}

export async function mockRegisterCreditPayment(
  establishmentId: string,
  creditId: string,
  input: RegisterCreditPaymentInput,
): Promise<Credit> {
  const state = load(establishmentId);
  const credit = state.credits.find((item) => item.id === creditId);
  if (!credit) throw fail('CREDIT_NOT_FOUND', 'El crédito ya no existe en esta sede.');
  if (credit.status === 'closed') {
    throw fail('CREDIT_ALREADY_CLOSED', 'El crédito ya está cerrado.');
  }

  const amount = BigInt(input.amountMinor);
  const balance = BigInt(credit.balanceMinor);
  if (amount <= 0n) throw fail('CREDIT_PAYMENT_INVALID', 'El abono debe ser mayor a cero.');
  if (amount > balance) {
    throw fail('CREDIT_PAYMENT_EXCEEDS_BALANCE', 'El abono supera el saldo pendiente.');
  }

  const payment: CreditPayment = {
    id: `mock-payment-${Date.now()}`,
    creditId,
    amountMinor: amount.toString(),
    method: input.method,
    settlesBalance: amount === balance,
    note: input.note?.trim() || null,
    createdAt: new Date().toISOString(),
    createdByUserId: 'mock-user-owner',
  };

  credit.payments = [...credit.payments, payment];
  credit.paidMinor = (BigInt(credit.paidMinor) + amount).toString();
  credit.balanceMinor = (balance - amount).toString();
  save(establishmentId, state);
  return clone(credit);
}

export async function mockCloseCredit(
  establishmentId: string,
  creditId: string,
): Promise<Credit> {
  const state = load(establishmentId);
  const credit = state.credits.find((item) => item.id === creditId);
  if (!credit) throw fail('CREDIT_NOT_FOUND', 'El crédito ya no existe en esta sede.');
  if (credit.status === 'closed') return clone(credit);
  if (BigInt(credit.balanceMinor) !== 0n) {
    throw fail(
      'CREDIT_BALANCE_PENDING',
      'Solo puedes cerrar un crédito con saldo cero.',
    );
  }
  credit.status = 'closed';
  credit.closedAt = new Date().toISOString();
  save(establishmentId, state);
  return clone(credit);
}

export async function mockFetchCustomerProfile(
  establishmentId: string,
  customerId: string,
): Promise<CustomerProfile> {
  const customer = load(establishmentId).customers.find(
    (item) => item.id === customerId,
  );
  if (!customer) throw fail('CUSTOMER_NOT_FOUND', 'El cliente no existe en esta sede.');
  return clone(customer);
}

export async function mockUpdateCustomerPhoto(
  establishmentId: string,
  customerId: string,
  photoDataUrl: string,
): Promise<CustomerProfile> {
  const state = load(establishmentId);
  const customer = state.customers.find((item) => item.id === customerId);
  if (!customer) throw fail('CUSTOMER_NOT_FOUND', 'El cliente no existe en esta sede.');
  customer.photoUrl = photoDataUrl;
  save(establishmentId, state);
  return clone(customer);
}

/** Solo para pruebas: descarta la semilla y la foto guardada. */
export function resetCreditsMock(): void {
  memory.clear();
  if (typeof localStorage === 'undefined') return;
  try {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(STORAGE_PREFIX));
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Sin almacenamiento no hay nada que limpiar.
  }
}

export type { CreditPaymentMethod };
