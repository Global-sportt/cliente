import { describe, expect, it } from 'vitest';
import {
  clearPendingWithdrawal,
  markPendingResolved,
  newWithdrawalKey,
  readPendingScopes,
  readPendingState,
  readPendingWithdrawals,
  savePendingWithdrawal,
  type PendingWithdrawal,
} from '../../src/operacion/shiftPending';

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

function pending(key: string, overrides: Partial<PendingWithdrawal> = {}): PendingWithdrawal {
  return {
    key,
    openingVersion: 3,
    amountMinor: 1_000_000,
    withdrawnByName: 'Caja',
    ...overrides,
  };
}

describe('retiro pendiente', () => {
  it('guarda y recupera la clave con los datos exactos', () => {
    const storage = memoryStorage();
    const item = pending('key-1');

    expect(savePendingWithdrawal('est-1', 'shift-1', item, storage)).toBe(true);

    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([item]);
    expect(readPendingWithdrawals('est-2', 'shift-1', storage)).toEqual([]);
    expect(clearPendingWithdrawal('est-1', 'shift-1', 'key-1', storage)).toBe(true);
    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([]);
  });

  it('mantiene pendientes independientes por clave y borra solo el confirmado', () => {
    const storage = memoryStorage();
    const first = pending('key-a', { amountMinor: 1_000_000, withdrawnByName: 'Caja A' });
    const second = pending('key-b', { amountMinor: 2_000_000, withdrawnByName: 'Caja B' });

    expect(savePendingWithdrawal('est-1', 'shift-1', first, storage)).toBe(true);
    expect(savePendingWithdrawal('est-1', 'shift-1', second, storage)).toBe(true);

    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([first, second]);

    expect(clearPendingWithdrawal('est-1', 'shift-1', first.key, storage)).toBe(true);
    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([second]);

    expect(clearPendingWithdrawal('est-1', 'shift-1', second.key, storage)).toBe(true);
    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([]);
  });

  it('no mezcla pendientes de turnos u otras sedes con prefijos parecidos', () => {
    const storage = memoryStorage();
    const own = pending('key-1');
    savePendingWithdrawal('est-1', 'shift-1', own, storage);
    savePendingWithdrawal('est-1', 'shift-10', pending('key-2'), storage);
    savePendingWithdrawal('est-10', 'shift-1', pending('key-3'), storage);

    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([own]);
  });

  it('agrupa todos los ámbitos guardados de la sede sin depender del turno actual', () => {
    const storage = memoryStorage();
    const oldPending = pending('key-1');
    const oldCleanup = pending('key-2');
    savePendingWithdrawal('est-1', 'shift-old', oldPending, storage);
    savePendingWithdrawal('est-1', 'shift-other', pending('key-3'), storage);
    markPendingResolved('est-1', 'shift-old', oldCleanup, 'confirmed', storage);
    savePendingWithdrawal('est-2', 'shift-old', pending('key-4'), storage);

    expect(readPendingScopes('est-1', storage)).toEqual([
      {
        shiftId: 'shift-old',
        pending: [oldPending],
        cleanups: [{ ...oldCleanup, outcome: 'confirmed' }],
      },
      {
        shiftId: 'shift-other',
        pending: [pending('key-3')],
        cleanups: [],
      },
    ]);
  });

  it('ignora ámbitos rotos o corruptos y devuelve null ante fallos de lectura', () => {
    const storage = memoryStorage();
    storage.setItem('reservas:shift-withdrawal-pending:est-1:shift-sin-clave', '{}');
    storage.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-roto:key-bad',
      '{',
    );
    storage.setItem(
      'reservas:shift-withdrawal-pending:est-1:%E0%A4%A:key-bad',
      JSON.stringify(pending('key-bad')),
    );
    expect(readPendingScopes('est-1', storage)).toEqual([]);
    expect(readPendingScopes('est-1', null)).toBeNull();

    const broken = memoryStorage();
    broken.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-1:key-1',
      JSON.stringify(pending('key-1')),
    );
    broken.key = () => {
      throw new Error('lectura bloqueada');
    };
    expect(readPendingScopes('est-1', broken)).toBeNull();
  });

  it('ignora un pendiente corrupto, incompleto o con clave ajena', () => {
    const storage = memoryStorage();
    storage.setItem('reservas:shift-withdrawal-pending:est-1:shift-1:key-bad', '{');
    storage.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-1:key-empty',
      JSON.stringify({ key: '', openingVersion: 0, amountMinor: 0 }),
    );
    storage.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-1:key-other',
      JSON.stringify(pending('key-foreign')),
    );
    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([]);
  });

  it('informa fallo cuando no hay almacenamiento o falla al escribir', () => {
    const broken = memoryStorage();
    broken.setItem = () => {
      throw new Error('cuota');
    };
    const item = pending('key-1');

    expect(savePendingWithdrawal('est-1', 'shift-1', item, null)).toBe(false);
    expect(savePendingWithdrawal('est-1', 'shift-1', item, broken)).toBe(false);
    expect(readPendingWithdrawals('est-1', 'shift-1', null)).toBeNull();
    expect(clearPendingWithdrawal('est-1', 'shift-1', 'key-1', null)).toBe(false);
  });

  it('devuelve null si la lectura del almacenamiento falla', () => {
    const broken = memoryStorage();
    broken.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-1:key-1',
      JSON.stringify(pending('key-1')),
    );
    broken.key = () => {
      throw new Error('lectura bloqueada');
    };

    expect(readPendingWithdrawals('est-1', 'shift-1', broken)).toBeNull();
  });

  it('conserva una resolución para no volver a mostrarla como pendiente tras remontar', () => {
    const storage = memoryStorage();
    const item = pending('key-1');

    expect(savePendingWithdrawal('est-1', 'shift-1', item, storage)).toBe(true);
    expect(
      markPendingResolved('est-1', 'shift-1', item, 'confirmed', storage),
    ).toBe(true);

    expect(readPendingWithdrawals('est-1', 'shift-1', storage)).toEqual([]);
    expect(readPendingState('est-1', 'shift-1', storage)).toEqual({
      pending: [],
      cleanups: [{ ...item, outcome: 'confirmed' }],
    });
    expect(clearPendingWithdrawal('est-1', 'shift-1', item.key, storage)).toBe(
      true,
    );
    expect(readPendingState('est-1', 'shift-1', storage)).toEqual({
      pending: [],
      cleanups: [],
    });
  });

  it('ignora una resolución corrupta o con resultado desconocido', () => {
    const storage = memoryStorage();
    storage.setItem(
      'reservas:shift-withdrawal-pending:est-1:shift-1:key-bad',
      JSON.stringify({ ...pending('key-bad'), outcome: 'otro' }),
    );
    expect(readPendingState('est-1', 'shift-1', storage)).toEqual({
      pending: [],
      cleanups: [],
    });
    expect(markPendingResolved('est-1', 'shift-1', pending('k'), 'confirmed', null)).toBe(false);
  });

  it('genera claves distintas para movimientos distintos', () => {
    const first = newWithdrawalKey();
    const second = newWithdrawalKey();
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    expect(first).not.toBe(second);
  });
});
