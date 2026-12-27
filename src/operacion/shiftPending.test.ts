import { describe, expect, it } from 'vitest';
import {
  clearPendingWithdrawal,
  newWithdrawalKey,
  readPendingWithdrawal,
  savePendingWithdrawal,
  type PendingWithdrawal,
} from './shiftPending';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  } as Storage;
}

describe('retiro pendiente', () => {
  it('guarda y recupera la clave con los datos exactos', () => {
    const storage = memoryStorage();
    const pending: PendingWithdrawal = {
      key: 'key-1',
      openingVersion: 3,
      amountMinor: 1_000_000,
      withdrawnByName: 'Caja',
    };
    savePendingWithdrawal('est-1', 'shift-1', pending, storage);

    expect(readPendingWithdrawal('est-1', 'shift-1', storage)).toEqual(pending);
    expect(readPendingWithdrawal('est-2', 'shift-1', storage)).toBeNull();

    clearPendingWithdrawal('est-1', 'shift-1', storage);
    expect(readPendingWithdrawal('est-1', 'shift-1', storage)).toBeNull();
  });

  it('ignora un pendiente corrupto o incompleto', () => {
    const storage = memoryStorage();
    storage.setItem('reservas:shift-withdrawal-pending:est-1:shift-1', '{');
    expect(readPendingWithdrawal('est-1', 'shift-1', storage)).toBeNull();

    storage.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-1',
      JSON.stringify({ key: '', openingVersion: 0, amountMinor: 0 }),
    );
    expect(readPendingWithdrawal('est-1', 'shift-1', storage)).toBeNull();
  });

  it('genera claves distintas para movimientos distintos', () => {
    const first = newWithdrawalKey();
    const second = newWithdrawalKey();
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    expect(first).not.toBe(second);
  });
});
