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

/** Vacía las cachés documentales; solo para aislar pruebas. */
export function resetPlayerIdentityCache(): void {
  documentByPlayer.clear();
  playerByDocument.clear();
}

export function resolvePlayerIdByNationalId(
  document: string,
  customers: EstablishmentCustomer[],
): string | null {
  const key = normalizeNationalId(document);
  if (key.length < 6) return null;

  // La sede activa manda: un emparejamiento cacheado de otra sede no debe
  // pisar al cliente correcto de la sede actual.
  const fromCustomer = customers.find(
    (customer) => customer.nationalId && normalizeNationalId(customer.nationalId) === key,
  );
  if (fromCustomer) return fromCustomer.id;

  return playerByDocument.get(key) ?? null;
}

export function formatNationalIdDisplay(playerId: string): string | null {
  const value = getPlayerNationalId(playerId);
  if (!value) return null;
  return formatThousandsDotSeparated(value);
}