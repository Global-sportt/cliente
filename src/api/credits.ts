import { assertPaginatedContinuation } from './paginatedList';
import { request } from './client';
import {
  creditsMockEnabled,
  mockCloseCredit,
  mockCreateCredit,
  mockFetchCredit,
  mockFetchCredits,
  mockFetchCustomerProfile,
  mockRegisterCreditPayment,
  mockUpdateCustomerPhoto,
} from '../mocks/creditsMock';

/**
 * Contrato del módulo de créditos de clientes.
 *
 * Montos: enteros en unidades menores (centavos) como string decimal, igual
 * que el resto de la API. La sede siempre viaja en la ruta; el cuerpo nunca la
 * repite. Toda consulta queda acotada a una sede y a la sesión actual.
 *
 * La API devuelve el deudor y la cancha anidados (`debtor`, `space`), llama
 * `paid` al estado final y recibe el rango como `from`/`to`. El portal trabaja
 * con un modelo plano y con `closed`; `mapApiCredit` concentra esa traducción
 * para que tabla, detalle y export no repitan el mapeo.
 */

export type CreditStatus = 'open' | 'closed';
export type CreditPaymentMethod = 'cash' | 'transfer' | 'card';

export interface CreditPayment {
  id: string;
  creditId: string;
  amountMinor: string;
  method: CreditPaymentMethod;
  /** Un abono que dejó el saldo en cero. */
  settlesBalance: boolean;
  note: string | null;
  createdAt: string;
  createdByUserId: string;
}

export interface Credit {
  id: string;
  establishmentId: string;
  customerId: string;
  debtorNationalId: string;
  customerName: string | null;
  spaceId: string;
  spaceName: string;
  /** Reserva que originó la cuenta por cobrar. */
  bookingId: string | null;
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  paidMinor: string;
  balanceMinor: string;
  currency: string;
  status: CreditStatus;
  createdAt: string;
  closedAt: string | null;
  payments: CreditPayment[];
}

export interface CreditSummary {
  totalMinor: string;
  paidMinor: string;
  balanceMinor: string;
  count: number;
  openCount: number;
  closedCount: number;
}

export interface CreditListPage {
  items: Credit[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: CreditSummary;
}

/** Filtros del portal; `createdFrom`/`createdTo` viajan como `from`/`to`. */
export interface CreditFilters {
  nationalId?: string;
  createdFrom?: string;
  createdTo?: string;
  status?: CreditStatus;
}

export interface CreditListQuery extends CreditFilters {
  limit?: number;
  cursor?: string;
}

export interface RegisterCreditPaymentInput {
  amountMinor: string;
  method: CreditPaymentMethod;
  note?: string | null;
}

export interface CustomerProfile {
  id: string;
  displayName: string | null;
  email: string;
  phone: string | null;
  nationalId: string | null;
  /** Fecha de nacimiento (`YYYY-MM-DD`) o null si no está registrada. */
  birthDate: string | null;
  photoUrl: string | null;
  createdAt?: string;
}

/** Respuesta cruda de la API: deudor y cancha anidados, estado `open|paid`. */
type ApiCreditStatus = 'open' | 'paid' | 'closed';

interface ApiCreditPaymentDto {
  id: string;
  amountMinor?: string | number;
  paymentMethod?: CreditPaymentMethod;
  method?: CreditPaymentMethod;
  paidAt?: string;
  createdAt?: string;
  note?: string | null;
  createdByUserId?: string;
  settlesBalance?: boolean;
}

interface ApiDebtorDto {
  userId?: string;
  id?: string;
  name?: string | null;
  nationalId?: string | null;
}

interface ApiSpaceDto {
  id?: string;
  name?: string;
}

export interface ApiCreditDto {
  id: string;
  establishmentId: string;
  bookingId?: string;
  bookingPublicCode?: string;
  debtor?: ApiDebtorDto;
  customerId?: string;
  debtorNationalId?: string;
  customerName?: string | null;
  space?: ApiSpaceDto;
  spaceId?: string;
  spaceName?: string;
  startsAt: string;
  endsAt: string;
  totalMinor: string;
  paidMinor?: string;
  balanceMinor?: string;
  currency: string;
  status: ApiCreditStatus;
  createdAt: string;
  closedAt?: string | null;
  payments?: ApiCreditPaymentDto[];
}

interface ApiCreditListDto {
  items: ApiCreditDto[];
  nextCursor?: string | null;
  hasMore?: boolean;
}

interface ApiCustomerDto {
  id?: string;
  userId?: string;
  displayName?: string | null;
  name?: string | null;
  email?: string;
  phone?: string | null;
  nationalId?: string | null;
  birthDate?: string | null;
  /** La API guarda la foto del perfil en `avatarUrl`. */
  photoUrl?: string | null;
  avatarUrl?: string | null;
  createdAt?: string;
}

function minorString(value: unknown): string {
  if (typeof value === 'string' && /^\d+$/.test(value)) return value;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return BigInt(Math.trunc(value)).toString();
  }
  return '0';
}

function sumMinor(values: readonly string[]): string {
  return values.reduce((total, value) => total + BigInt(minorString(value)), 0n).toString();
}

/**
 * Traduce los abonos de la API. `settlesBalance` no viaja en el listado, así
 * que se deriva del acumulado: el abono que alcanza el total es el completo.
 */
function mapPayments(
  creditId: string,
  payments: readonly ApiCreditPaymentDto[] | undefined,
  totalMinor: string,
): CreditPayment[] {
  const ordered = [...(payments ?? [])].sort((left, right) =>
    (left.paidAt ?? left.createdAt ?? '').localeCompare(right.paidAt ?? right.createdAt ?? ''),
  );
  const total = BigInt(minorString(totalMinor));
  let accumulated = 0n;

  return ordered.map((payment) => {
    const amountMinor = minorString(payment.amountMinor);
    accumulated += BigInt(amountMinor);
    return {
      id: payment.id,
      creditId,
      amountMinor,
      method: (payment.paymentMethod ?? payment.method ?? 'cash') as CreditPaymentMethod,
      settlesBalance: payment.settlesBalance ?? (total > 0n && accumulated === total),
      note: payment.note ?? null,
      createdAt: payment.paidAt ?? payment.createdAt ?? new Date().toISOString(),
      createdByUserId: payment.createdByUserId ?? '',
    };
  });
}

export function mapApiCredit(dto: ApiCreditDto): Credit {
  const payments = mapPayments(dto.id, dto.payments, dto.totalMinor);
  const totalMinor = minorString(dto.totalMinor);
  const paidMinor =
    dto.paidMinor !== undefined
      ? minorString(dto.paidMinor)
      : sumMinor(payments.map((item) => item.amountMinor));
  const balance =
    dto.balanceMinor !== undefined
      ? BigInt(minorString(dto.balanceMinor))
      : BigInt(totalMinor) - BigInt(paidMinor);

  return {
    id: dto.id,
    establishmentId: dto.establishmentId,
    customerId: dto.debtor?.userId ?? dto.debtor?.id ?? dto.customerId ?? '',
    debtorNationalId: dto.debtor?.nationalId ?? dto.debtorNationalId ?? '',
    customerName: dto.debtor?.name ?? dto.customerName ?? null,
    spaceId: dto.space?.id ?? dto.spaceId ?? '',
    spaceName: dto.space?.name ?? dto.spaceName ?? 'Cancha',
    bookingId: dto.bookingId ?? null,
    startsAt: dto.startsAt,
    endsAt: dto.endsAt,
    totalMinor,
    paidMinor,
    balanceMinor: (balance > 0n ? balance : 0n).toString(),
    currency: dto.currency,
    status: dto.status === 'open' ? 'open' : 'closed',
    createdAt: dto.createdAt,
    closedAt: dto.closedAt ?? null,
    payments,
  };
}

function summaryOf(items: readonly Credit[]): CreditSummary {
  let total = 0n;
  let paid = 0n;
  let balance = 0n;
  let openCount = 0;
  let closedCount = 0;

  for (const credit of items) {
    total += BigInt(minorString(credit.totalMinor));
    paid += BigInt(minorString(credit.paidMinor));
    balance += BigInt(minorString(credit.balanceMinor));
    if (credit.status === 'closed') closedCount += 1;
    else openCount += 1;
  }

  return {
    totalMinor: total.toString(),
    paidMinor: paid.toString(),
    balanceMinor: balance.toString(),
    count: items.length,
    openCount,
    closedCount,
  };
}

export function mapApiCustomer(dto: ApiCustomerDto, fallbackId: string): CustomerProfile {
  return {
    id: dto.id ?? dto.userId ?? fallbackId,
    displayName: dto.displayName ?? dto.name ?? null,
    email: dto.email ?? '',
    phone: dto.phone ?? null,
    nationalId: dto.nationalId ?? null,
    birthDate: dto.birthDate ? dto.birthDate.slice(0, 10) : null,
    photoUrl: dto.photoUrl ?? dto.avatarUrl ?? null,
    createdAt: dto.createdAt,
  };
}

export const creditKeys = {
  list: (establishmentId: string, filters: string) =>
    ['credits', establishmentId, filters, 'page'] as const,
  listPrefix: (establishmentId: string) => ['credits', establishmentId] as const,
  detail: (establishmentId: string, creditId: string) =>
    ['credit', establishmentId, creditId] as const,
  customer: (establishmentId: string, customerId: string) =>
    ['customer-profile', establishmentId, customerId] as const,
};

function tenantPath(establishmentId: string, suffix: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}${suffix}`;
}

function creditParams(query: CreditListQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { limit: query.limit ?? 50 };
  if (query.cursor) params.cursor = query.cursor;
  // La API nombra el estado final `paid`; el portal lo muestra como cerrado.
  if (query.status) params.status = query.status === 'closed' ? 'paid' : 'open';
  if (query.nationalId) params.nationalId = query.nationalId;
  if (query.createdFrom) params.from = query.createdFrom;
  if (query.createdTo) params.to = query.createdTo;
  return params;
}

export function mapApiCreditPage(dto: ApiCreditListDto): CreditListPage {
  const items = (dto.items ?? []).map(mapApiCredit);
  return {
    items,
    nextCursor: dto.nextCursor ?? null,
    hasMore: dto.hasMore ?? Boolean(dto.nextCursor),
    summary: summaryOf(items),
  };
}

/** Una página de créditos, ya filtrada por la API y acotada a la sede. */
export function fetchCredits(
  establishmentId: string,
  query: CreditListQuery = {},
): Promise<CreditListPage> {
  if (creditsMockEnabled()) return mockFetchCredits(establishmentId, query);
  return request<ApiCreditListDto>(tenantPath(establishmentId, '/credits'), {
    params: creditParams(query),
  }).then(mapApiCreditPage);
}

const MAX_CREDIT_PAGES = 50;

/**
 * Recorre todas las páginas del filtro vigente para exportar la cartera
 * completa. Nunca pagina sobre una lista ya recortada en el navegador: el
 * cursor y los filtros son los mismos que ve la tabla.
 */
export async function fetchAllCredits(
  establishmentId: string,
  filters: CreditFilters = {},
  pageSize = 100,
): Promise<Credit[]> {
  const rows = new Map<string, Credit>();
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < MAX_CREDIT_PAGES; page += 1) {
    const data = await fetchCredits(establishmentId, {
      ...filters,
      limit: pageSize,
      cursor,
    });
    for (const credit of data.items) rows.set(credit.id, credit);
    if (!data.hasMore) return [...rows.values()];

    assertPaginatedContinuation(data);
    const next = data.nextCursor!;
    if (seenCursors.has(next)) {
      throw new Error('La API repitió el cursor de créditos; no se puede completar la exportación.');
    }
    seenCursors.add(next);
    cursor = next;
  }

  throw new Error('La cartera supera el máximo de páginas que puede exportar el portal.');
}

export function fetchCredit(establishmentId: string, creditId: string): Promise<Credit> {
  if (creditsMockEnabled()) return mockFetchCredit(establishmentId, creditId);
  return request<ApiCreditDto>(
    tenantPath(establishmentId, `/credits/${encodeURIComponent(creditId)}`),
  ).then(mapApiCredit);
}

/**
 * Un crédito nace de una reserva de la sede: la API toma el total de la
 * reserva, así que el portal solo envía el identificador.
 */
export function createCreditFromBooking(
  establishmentId: string,
  bookingId: string,
  idempotencyKey: string,
): Promise<Credit> {
  if (creditsMockEnabled()) return mockCreateCredit(establishmentId, bookingId);
  return request<ApiCreditDto>(tenantPath(establishmentId, '/credits'), {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    data: { bookingId },
  }).then(mapApiCredit);
}

export function registerCreditPayment(
  establishmentId: string,
  creditId: string,
  input: RegisterCreditPaymentInput,
  idempotencyKey: string,
): Promise<Credit> {
  if (creditsMockEnabled()) {
    return mockRegisterCreditPayment(establishmentId, creditId, input);
  }
  return request<ApiCreditDto>(
    tenantPath(establishmentId, `/credits/${encodeURIComponent(creditId)}/payments`),
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      data: {
        amountMinor: Number(input.amountMinor),
        paymentMethod: input.method,
        note: input.note ?? undefined,
      },
    },
  ).then(mapApiCredit);
}

export function closeCredit(
  establishmentId: string,
  creditId: string,
): Promise<Credit> {
  if (creditsMockEnabled()) return mockCloseCredit(establishmentId, creditId);
  return request<ApiCreditDto>(
    tenantPath(establishmentId, `/credits/${encodeURIComponent(creditId)}/close`),
    { method: 'POST', data: {} },
  ).then(mapApiCredit);
}

export function fetchCustomerProfile(
  establishmentId: string,
  customerId: string,
): Promise<CustomerProfile> {
  if (creditsMockEnabled()) return mockFetchCustomerProfile(establishmentId, customerId);
  return request<ApiCustomerDto>(
    tenantPath(establishmentId, `/customers/${encodeURIComponent(customerId)}`),
  ).then((dto) => mapApiCustomer(dto, customerId));
}

/**
 * Guarda la foto en la ficha del cliente. La API la persiste y devuelve la
 * ficha actualizada con la URL definitiva; la vista nunca guarda blobs locales
 * como si fueran la fuente de verdad.
 */
export function updateCustomerPhoto(
  establishmentId: string,
  customerId: string,
  photoDataUrl: string,
): Promise<CustomerProfile> {
  if (creditsMockEnabled()) {
    return mockUpdateCustomerPhoto(establishmentId, customerId, photoDataUrl);
  }
  return request<ApiCustomerDto>(
    tenantPath(establishmentId, `/customers/${encodeURIComponent(customerId)}/photo`),
    {
      method: 'PUT',
      data: { photoDataUrl },
    },
  ).then((dto) => mapApiCustomer(dto, customerId));
}
