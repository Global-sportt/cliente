import type { EstablishmentCustomer } from '../api/venue';
import { digitsOnly, formatThousandsDotSeparated } from '../lib/digits';

const documentByPlayer = new Map<string, string>();
const playerByDocument = new Map<string, string>();

/** Solo dígitos (cédula u otro documento nacional). */
export function normalizeNationalId(raw: string): string {
  return digitsOnly(raw);
}

export function registerPlayerNationalId(playerId: string, document: string): void {
  const key = normalizeNationalId(document);
  if (key.length < 6) return;
  documentByPlayer.set(playerId, key);
  playerByDocument.set(key, playerId);
}

export function getPlayerNationalId(playerId: string): string | undefined {
  return documentByPlayer.get(playerId);
}

export function resolvePlayerIdByNationalId(
  document: string,
  customers: EstablishmentCustomer[],
): string | null {
  const key = normalizeNationalId(document);
  if (key.length < 6) return null;
  const cached = playerByDocument.get(key);
  if (cached) return cached;

  const fromCustomer = customers.find(
    (customer) => customer.nationalId && normalizeNationalId(customer.nationalId) === key,
  );
  return fromCustomer?.id ?? null;
}

export function formatNationalIdDisplay(playerId: string): string | null {
  const value = getPlayerNationalId(playerId);
  if (!value) return null;
  return formatThousandsDotSeparated(value);
}