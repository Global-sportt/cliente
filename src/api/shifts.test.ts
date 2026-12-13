/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './testTransport';
import {
  closeShift,
  fetchShifts,
  openShift,
  reassignShiftResponsible,
  reopenShift,
  shiftKeys,
} from './shifts';

let transport: ReturnType<typeof installTransport> | undefined;

beforeEach(() => {
  // El cliente real lee la cookie CSRF antes de escribir (`GET /auth/csrf`).
  vi.stubGlobal('document', { cookie: '' });
});

afterEach(() => {
  transport?.restore();
  transport = undefined;
  vi.unstubAllGlobals();
});

/** El adaptador guarda el cuerpo ya serializado: se normaliza para comparar. */
function calls() {
  return (transport?.requests ?? []).map((request) => ({
    method: (request.method ?? 'get').toLowerCase(),
    url: request.url,
    params: request.params,
    data: typeof request.data === 'string' ? JSON.parse(request.data) : request.data,
  }));
}

function reply(data: unknown, status = 200) {
  transport = installTransport(() => ({ status, data }));
  return transport;
}

describe('turnos de la sede (`/establishments/:id/shifts`)', () => {
  it('lista el rango pedido con la clave de caché de la sede', async () => {
    reply([]);

    await fetchShifts('est-1', '2026-12-01', '2026-12-31');

    const [list] = calls();
    expect(list.method).toBe('get');
    expect(list.url).toBe('/establishments/est-1/shifts');
    expect(list.params).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(shiftKeys.list('est-1', '2026-12-01', '2026-12-31')).toEqual([
      'shifts',
      'est-1',
      '2026-12-01',
      '2026-12-31',
    ]);
  });

  it('abre un turno con POST y el cuerpo declarado', async () => {
    reply({ id: 'shift-1' }, 201);
    const input = {
      date: '2026-12-12',
      startTime: '08:00',
      endTime: '20:00',
      responsibleUserId: 'user-9',
    } as const;

    await openShift('est-1', input);

    const [open] = calls();
    expect(open.method).toBe('post');
    expect(open.url).toBe('/establishments/est-1/shifts');
    expect(open.data).toEqual(input);
  });

  it('cierra con su ruta propia y cuerpo opcional', async () => {
    reply({ id: 'shift-1', status: 'closed' });

    await closeShift('est-1', 'shift 1');
    await closeShift('est-1', 'shift-1', {
      adjustments: [
        { paymentMethod: 'cash', amountMinor: 500000, reason: 'Propina' },
      ],
    });

    const [first, second] = calls();
    expect(first.method).toBe('post');
    expect(first.url).toBe('/establishments/est-1/shifts/shift%201/close');
    expect(first.data).toEqual({});
    expect(second.data).toEqual({
      adjustments: [
        { paymentMethod: 'cash', amountMinor: 500000, reason: 'Propina' },
      ],
    });
  });

  it('reabre y reasigna responsable con las rutas de la API', async () => {
    reply({ id: 'shift-1' });

    await reopenShift('est-1', 'shift-1');
    await reassignShiftResponsible('est-1', 'shift-1', 'user-9');

    const [reopen, reassign] = calls();
    expect(reopen).toMatchObject({
      method: 'post',
      url: '/establishments/est-1/shifts/shift-1/reopen',
    });
    expect(reassign).toMatchObject({
      method: 'patch',
      url: '/establishments/est-1/shifts/shift-1/responsible',
      data: { responsibleUserId: 'user-9' },
    });
  });
});
