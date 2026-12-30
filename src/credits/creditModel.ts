import { currencyExponent as currencyDecimals } from '../lib/money';
import type {
  Credit,
  CreditFilters,
  CreditPayment,
  CreditPaymentMethod,
  CreditStatus,
  CreditSummary,
} from '../api/credits';
import { dateInTimeZone } from '../dashboard/venueTime';
import { digitsOnly } from '../lib/digits';

/** Estado editable de la barra de filtros; `all` no viaja a la API. */
export interface CreditFilterForm {
  nationalId: string;
  createdFrom: string;
  createdTo: string;
  status: 'all' | CreditStatus;
}

export const EMPTY_CREDIT_FILTERS: CreditFilterForm = {
  nationalId: '',
  createdFrom: '',
  createdTo: '',
  status: 'all',
};

export const CREDIT_STATUS_LABEL: Record<CreditStatus, string> = {
  open: 'Pendiente',
  closed: 'Pagado',
};

export const CREDIT_PAYMENT_METHOD_LABEL: Record<CreditPaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
};

/**
 * Estados de reserva que la API admite para abrir una cuenta por cobrar
 * (`CREDIT_ELIGIBLE_BOOKING_STATUSES` en api-cu-creditos). El portal usa la
 * misma lista para no ofrecer un botón que respondería 409.
 */
export const CREDIT_ELIGIBLE_BOOKING_STATUSES = [
  'confirmed',
  'checked_in',
  'completed',
  'no_show',
] as const;

export function isBookingCreditable(status: string): boolean {
  return (CREDIT_ELIGIBLE_BOOKING_STATUSES as readonly string[]).includes(status);
}

/** Normaliza cédula a dígitos y recorta fechas vacías. */
export function normalizeCreditFilters(filters: CreditFilterForm): CreditFilterForm {
  return {
    nationalId: digitsOnly(filters.nationalId, 12),
    createdFrom: filters.createdFrom.trim(),
    createdTo: filters.createdTo.trim(),
    status: filters.status,
  };
}

/** Clave estable para la caché de React Query; no depende del orden del objeto. */
export function creditFiltersKey(filters: CreditFilterForm): string {
  return [
    filters.nationalId,
    filters.createdFrom,
    filters.createdTo,
    filters.status,
  ].join('|');
}

/** Traduce el formulario al contrato de query: `all` y vacíos no viajan. */
export function toCreditApiFilters(filters: CreditFilterForm): CreditFilters {
  return {
    nationalId: filters.nationalId || undefined,
    createdFrom: filters.createdFrom || undefined,
    createdTo: filters.createdTo || undefined,
    status: filters.status === 'all' ? undefined : filters.status,
  };
}

export function hasActiveCreditFilters(filters: CreditFilterForm): boolean {
  return (
    filters.nationalId.length > 0 ||
    filters.createdFrom.length > 0 ||
    filters.createdTo.length > 0 ||
    filters.status !== 'all'
  );
}

/** Un rango invertido no debe consultar ni exportar. */
export function isCreditRangeInvalid(filters: CreditFilterForm): boolean {
  return Boolean(
    filters.createdFrom &&
      filters.createdTo &&
      filters.createdFrom > filters.createdTo,
  );
}

/** La API rechaza rangos de creación mayores a 366 días. */
export const CREDIT_MAX_RANGE_DAYS = 366;

function dayNumber(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000;
}

/** Días (inclusivos) del rango de creación, o null si falta un extremo. */
export function creditRangeDays(filters: CreditFilterForm): number | null {
  if (!filters.createdFrom || !filters.createdTo) return null;
  const from = dayNumber(filters.createdFrom);
  const to = dayNumber(filters.createdTo);
  if (from === null || to === null || to < from) return null;
  return to - from + 1;
}

export function isCreditRangeTooLong(filters: CreditFilterForm): boolean {
  const days = creditRangeDays(filters);
  return days !== null && days > CREDIT_MAX_RANGE_DAYS;
}

function bigintOrZero(value: string): bigint {
  try {
    return BigInt(String(value).split('.')[0] || '0');
  } catch {
    return 0n;
  }
}

/** Saldo derivado de total y abonos; nunca negativo. */
export function creditBalanceMinor(
  credit: Pick<Credit, 'totalMinor' | 'paidMinor'>,
): string {
  const balance = bigintOrZero(credit.totalMinor) - bigintOrZero(credit.paidMinor);
  return (balance > 0n ? balance : 0n).toString();
}

export function paidMinorFromPayments(payments: readonly CreditPayment[]): string {
  return payments
    .reduce((total, payment) => total + bigintOrZero(payment.amountMinor), 0n)
    .toString();
}

export function isCreditSettled(credit: Pick<Credit, 'balanceMinor'>): boolean {
  return bigintOrZero(credit.balanceMinor) === 0n;
}

/** El cierre es una acción explícita y solo procede con saldo cero. */
export function canCloseCredit(
  credit: Pick<Credit, 'status' | 'balanceMinor'>,
): boolean {
  return credit.status === 'open' && isCreditSettled(credit);
}

export function summarizeCredits(credits: readonly Credit[]): CreditSummary {
  let total = 0n;
  let paid = 0n;
  let balance = 0n;
  let openCount = 0;
  let closedCount = 0;

  for (const credit of credits) {
    total += bigintOrZero(credit.totalMinor);
    paid += bigintOrZero(credit.paidMinor);
    balance += bigintOrZero(credit.balanceMinor);
    if (credit.status === 'closed') closedCount += 1;
    else openCount += 1;
  }

  return {
    totalMinor: total.toString(),
    paidMinor: paid.toString(),
    balanceMinor: balance.toString(),
    count: credits.length,
    openCount,
    closedCount,
  };
}

/** Totales de la cartera en la moneda congelada de cada crédito. */
export interface CreditCurrencySummary {
  currency: string;
  totalMinor: string;
  paidMinor: string;
  balanceMinor: string;
}

/**
 * Agrupa los totales por la moneda de cada crédito: una cartera con créditos
 * de otra moneda no mezcla unidades menores ni se rotula con la moneda de la
 * sede.
 */
export function summarizeCreditsByCurrency(
  credits: readonly Credit[],
): CreditCurrencySummary[] {
  const groups = new Map<string, { total: bigint; paid: bigint; balance: bigint }>();

  for (const credit of credits) {
    const currency = credit.currency || 'COP';
    const group = groups.get(currency) ?? { total: 0n, paid: 0n, balance: 0n };
    group.total += bigintOrZero(credit.totalMinor);
    group.paid += bigintOrZero(credit.paidMinor);
    group.balance += bigintOrZero(credit.balanceMinor);
    groups.set(currency, group);
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, group]) => ({
      currency,
      totalMinor: group.total.toString(),
      paidMinor: group.paid.toString(),
      balanceMinor: group.balance.toString(),
    }));
}

export function sortCreditsNewestFirst(credits: readonly Credit[]): Credit[] {
  return [...credits].sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
}

/** Filtro combinado (AND) sobre la página o sobre un conjunto local. */
export function matchesCreditFilters(
  credit: Credit,
  filters: CreditFilterForm,
  timeZone: string,
): boolean {
  if (filters.status !== 'all' && credit.status !== filters.status) return false;

  if (filters.nationalId) {
    const document = digitsOnly(credit.debtorNationalId, 12);
    if (!document.includes(filters.nationalId)) return false;
  }

  if (filters.createdFrom || filters.createdTo) {
    const createdDay = dateInTimeZone(timeZone, new Date(credit.createdAt));
    if (filters.createdFrom && createdDay < filters.createdFrom) return false;
    if (filters.createdTo && createdDay > filters.createdTo) return false;
  }

  return true;
}

/** Escala compartida con la API: COP en pesos enteros. */
export { currencyExponent as currencyDecimals } from '../lib/money';
/** Caracteres admitidos en un monto escrito a mano; el signo queda fuera. */
const AMOUNT_ALLOWED = /^[\d.,'\s\u00a0]+$/;
/**
 * Entero válido: solo dígitos, o grupos de miles (1 a 3 dígitos en el primero,
 * exactamente 3 en los siguientes). Un separador con otra longitud no es
 * agrupación ni decimal: se rechaza.
 */
const AMOUNT_GROUPING = /^(?:\d+|\d{1,3}(?:[.,']\d{3})+)$/;

const AMOUNT_MAX_INTEGER_DIGITS = 14;

/**
 * Convierte un monto escrito por la persona a unidades menores.
 *
 * Se valida **antes** de limpiar separadores: un signo (`-100`) o un decimal
 * que la moneda no admite (`1,50` en COP) se rechazan en vez de convertirse en
 * otro número. Formatos válidos se conservan: agrupación de miles (`45.000`,
 * `1 200`, `1'200`) y, solo en monedas con decimales, `1,50`, `1.234,50` o
 * `1,234.50`. Un separador repetido agrupa miles (`1.000.000`). Un único
 * separador seguido de hasta tantos dígitos como decimales tenga la moneda es
 * decimal (`1.000` en KWD es 1,000 KWD); si la cola no cabe en la escala, el
 * separador agrupa miles (`1.234` en USD es 1.234 USD).
 *
 * Devuelve null para vacío, cero, negativos o texto no numérico.
 */
export function amountToMinor(raw: string, currency = 'COP'): string | null {
  const text = raw.trim();
  if (!text || !AMOUNT_ALLOWED.test(text)) return null;

  const decimals = currencyDecimals(currency);
  const compact = text.replace(/\s|\u00a0/g, '');
  const lastSeparator = Math.max(compact.lastIndexOf('.'), compact.lastIndexOf(','));
  let integerPart = compact;
  let fractionPart = '';

  if (lastSeparator > 0) {
    const separator = compact[lastSeparator];
    const repeated = compact.split(separator).length > 2;
    const tail = compact.slice(lastSeparator + 1);
    const head = compact.slice(0, lastSeparator);
    // Decimal solo si el separador no se repite, la moneda lo admite y la cola
    // trae entre 1 y `decimals` dígitos.
    if (!repeated && decimals > 0 && tail.length >= 1 && tail.length <= decimals) {
      integerPart = head;
      fractionPart = tail;
    }
  }

  if (fractionPart && !/^\d+$/.test(fractionPart)) return null;
  if (!AMOUNT_GROUPING.test(integerPart)) return null;

  const digits = integerPart.replace(/\D/g, '');
  if (!digits || digits.length > AMOUNT_MAX_INTEGER_DIGITS) return null;

  const minor = BigInt(`${digits}${fractionPart.padEnd(decimals, '0')}`);
  if (minor <= 0n) return null;
  return minor.toString();
}

/** Monto en pesos colombianos (sin decimales) a unidades menores. */
export function pesosToMinor(raw: string): string | null {
  return amountToMinor(raw, 'COP');
}

/** Saldo en unidades menores a un monto editable de la moneda. */
export function minorToPesosInput(minor: string, currency = 'COP'): string {
  const value = bigintOrZero(minor);
  const scale = currencyDecimals(currency);
  if (scale === 0) return value.toString();
  const factor = 10n ** BigInt(scale);
  const major = value / factor;
  const cents = value % factor;
  if (cents === 0n) return major.toString();
  return `${major},${cents.toString().padStart(scale, '0')}`;
}

export type PaymentAmountError = 'EMPTY' | 'EXCEEDS_BALANCE' | null;

export function paymentAmountError(
  raw: string,
  balanceMinor: string,
  currency = 'COP',
): PaymentAmountError {
  const minor = amountToMinor(raw, currency);
  if (!minor) return 'EMPTY';
  if (BigInt(minor) > bigintOrZero(balanceMinor)) return 'EXCEEDS_BALANCE';
  return null;
}

export function paymentAmountErrorMessage(
  error: PaymentAmountError,
  balanceMinor: string,
  currency = 'COP',
): string | null {
  if (error === 'EMPTY') return 'Ingresa un monto mayor a cero.';
  if (error === 'EXCEEDS_BALANCE') {
    const code = (currency || 'COP').trim().toUpperCase() || 'COP';
    return `El abono no puede superar el saldo pendiente (${minorToPesosInput(balanceMinor, currency)} ${code}).`;
  }
  return null;
}

/**
 * Años cumplidos a la fecha indicada (`YYYY-MM-DD`). Sin fecha válida no hay
 * edad registrada; una fecha futura tampoco cuenta como cumplida.
 */
export function completedYears(
  birthDate: string | null | undefined,
  today: string,
): number | null {
  if (!birthDate) return null;
  const birth = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  const current = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today.trim());
  if (!birth || !current) return null;

  const birthYear = Number(birth[1]);
  const birthMonth = Number(birth[2]);
  const birthDay = Number(birth[3]);
  const todayYear = Number(current[1]);
  const todayMonth = Number(current[2]);
  const todayDay = Number(current[3]);

  if (
    birthMonth < 1 ||
    birthMonth > 12 ||
    birthDay < 1 ||
    birthDay > 31 ||
    todayMonth < 1 ||
    todayMonth > 12 ||
    todayDay < 1 ||
    todayDay > 31
  ) {
    return null;
  }

  const beforeBirthday =
    todayMonth < birthMonth ||
    (todayMonth === birthMonth && todayDay < birthDay);
  const years = todayYear - birthYear - (beforeBirthday ? 1 : 0);
  return years >= 0 ? years : null;
}

export function ageLabel(
  birthDate: string | null | undefined,
  today: string,
): string {
  const years = completedYears(birthDate, today);
  if (years === null) return 'Sin registrar';
  return years === 1 ? '1 año' : `${years} años`;
}

export function creditDay(credit: Pick<Credit, 'startsAt'>, timeZone: string): string {
  return dateInTimeZone(timeZone, new Date(credit.startsAt));
}

let idempotencyFallbackSequence = 0;

/**
 * Entropía de respaldo cuando `crypto.randomUUID` no está disponible (por
 * ejemplo fuera de un contexto seguro): `getRandomValues` sí suele existir.
 * Sin Web Crypto se combina tiempo de alta resolución y una secuencia local,
 * porque la clave solo necesita ser única, no impredecible.
 */
function idempotencyFallbackToken(): string {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  idempotencyFallbackSequence += 1;
  const origin =
    typeof performance !== 'undefined' && typeof performance.timeOrigin === 'number'
      ? Math.trunc(performance.timeOrigin)
      : Date.now();
  return `${origin.toString(16)}${idempotencyFallbackSequence.toString(16)}`;
}

/** Clave de idempotencia por envío; el reintento manual genera otra. */
export function newIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  return `credit-${Date.now()}-${idempotencyFallbackToken()}`;
}
