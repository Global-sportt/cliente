// @ts-nocheck -- gate deliberadamente rojo si falta el PR #38 o cambia el contrato de caja/COP.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestMock = vi.hoisted(() => vi.fn());

vi.mock('../../../src/api/client', () => ({
  requestForCurrentSession: requestMock,
}));

import * as shiftsApi from '../../../src/api/shifts';
import * as shiftOps from '../../../src/operacion/shifts';

/**
 * Gate funcional de despliegue del contrato de caja cash-v1.
 *
 * Ejercita el código real del cliente que introduce el PR #38 (versionado,
 * conteo, idempotencia y reapertura). No es una comprobación por grep: las
 * funciones y módulos se ejecutan y se verifica el efecto observable en la
 * petición HTTP y en el almacenamiento de pendientes.
 */

beforeEach(() => {
  requestMock.mockReset();
  requestMock.mockResolvedValue({});
});

describe('gate de contrato de caja cash-v1 (PR #38)', () => {
  it('versionado: envía openingVersion al cerrar y reasignar', async () => {
    await shiftsApi.closeShift('e1', 's1', {
      countedCashMinor: '9223372036854775807',
      openingVersion: 3,
      withdrawalsTotalMinor: '1000000',
      cashSalesMinor: '5000000',
      cashCountId: 'count-1',
    });

    expect(requestMock).toHaveBeenLastCalledWith('/establishments/e1/shifts/s1/close', {
      method: 'POST',
      data: {
        countedCashMinor: '9223372036854775807',
        openingVersion: 3,
        withdrawalsTotalMinor: '1000000',
        cashSalesMinor: '5000000',
        cashCountId: 'count-1',
      },
    });

    await shiftsApi.reassignShiftResponsible('e1', 's1', {
      openingVersion: 4,
      responsibleUserId: 'u2',
    });
    expect(requestMock).toHaveBeenLastCalledWith(
      '/establishments/e1/shifts/s1/responsible',
      {
        method: 'PATCH',
        data: { openingVersion: 4, responsibleUserId: 'u2' },
      },
    );
  });

  it('conteo: conserva importes exactos fuera del rango seguro y no inventa ceros', () => {
    // COP usa pesos enteros (escala 0); otras monedas escalan por su exponente.
    expect(shiftOps.cashCountFromPesos('100')).toBe(100);
    expect(shiftOps.cashCountFromPesos('100', 'USD')).toBe(10000);
    expect(shiftOps.cashCountFromPesos('92233720368547758')).toBe(
      '92233720368547758',
    );
    expect(shiftOps.cashCountFromPesos('92233720368547758', 'USD')).toBe(
      '9223372036854775800',
    );
    expect(shiftOps.cashCountFromPesos('')).toBeNull();
    expect(shiftOps.cashCountFromPesos('1,5')).toBeNull();
    expect(shiftOps.formatCashMinor(null)).toBe('—');

    const display = shiftOps.closeCashDisplay({
      openingCashMinor: undefined,
      cashSalesMinor: undefined,
      withdrawalsTotalMinor: undefined,
      shiftTotalMinor: undefined,
      profitMinor: undefined,
      expectedCashMinor: undefined,
      countedCashMinor: undefined,
      cashDifferenceMinor: undefined,
      totalMinor: '0',
    } as never);

    expect(display.openingCashMinor).toBeNull();
    expect(display.cashSalesMinor).toBeNull();
    expect(display.withdrawalsTotalMinor).toBeNull();
    expect(display.expectedCashMinor).toBeNull();
    expect(display.verifiedOpeningCashMinor).toBeNull();
  });

  it('idempotencia: conserva la clave y los datos del retiro pendiente por registro', async () => {
    const storage = memoryStorage();
    const pendingModule = await import('../../../src/operacion/shiftPending');
    const pending = {
      key: 'retiro-key-1',
      openingVersion: 2,
      amountMinor: 1_000_000,
      withdrawnByName: 'Caja',
    };

    expect(
      pendingModule.savePendingWithdrawal('e1', 's1', pending, storage),
    ).toBe(true);
    expect(pendingModule.readPendingWithdrawals('e1', 's1', storage)).toEqual([
      pending,
    ]);
    expect(
      pendingModule.savePendingWithdrawal(
        'e1',
        's1',
        {
          key: 'retiro-key-2',
          openingVersion: 2,
          amountMinor: 2_000_000,
          withdrawnByName: 'Caja',
        },
        storage,
      ),
    ).toBe(true);
    expect(
      pendingModule.clearPendingWithdrawal('e1', 's1', pending.key, storage),
    ).toBe(true);
    expect(pendingModule.readPendingWithdrawals('e1', 's1', storage)).toEqual([
      {
        key: 'retiro-key-2',
        openingVersion: 2,
        amountMinor: 2_000_000,
        withdrawnByName: 'Caja',
      },
    ]);
    expect(pendingModule.readPendingWithdrawals('e1', 's1', null)).toBeNull();

    await shiftsApi.createShiftWithdrawal(
      'e1',
      's1',
      {
        openingVersion: 2,
        amountMinor: 1_000_000,
        withdrawnByName: 'Caja',
      },
      'retiro-key-1',
    );
    expect(requestMock).toHaveBeenLastCalledWith(
      '/establishments/e1/shifts/s1/withdrawals',
      {
        method: 'POST',
        data: {
          openingVersion: 2,
          amountMinor: 1_000_000,
          withdrawnByName: 'Caja',
        },
        headers: { 'Idempotency-Key': 'retiro-key-1' },
      },
    );
  });

  it('reapertura: envía closeId y permite el fondo verificado histórico', async () => {
    await shiftsApi.reopenShift('e1', 's1', {
      closeId: 'close-1',
      verifiedOpeningCashMinor: 0,
    });
    expect(requestMock).toHaveBeenLastCalledWith('/establishments/e1/shifts/s1/reopen', {
      method: 'POST',
      data: { closeId: 'close-1', verifiedOpeningCashMinor: 0 },
    });

    await shiftsApi.reassignShiftResponsible('e1', 's1', {
      openingVersion: 4,
      responsibleUserId: 'u2',
    });
    expect(requestMock).toHaveBeenLastCalledWith(
      '/establishments/e1/shifts/s1/responsible',
      {
        method: 'PATCH',
        data: { openingVersion: 4, responsibleUserId: 'u2' },
      },
    );
  });
});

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
