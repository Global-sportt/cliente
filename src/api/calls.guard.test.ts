/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './client';
import {
  callErrorMessage,
  fetchCall,
  normalizeCall,
  normalizeCallPage,
} from './calls';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('convocatorias: normalización defensiva', () => {
  it('deriva cupos y campos ausentes sin inventar datos del solicitante', () => {
    const call = normalizeCall({
      id: 'call-9',
      description: 'Partido abierto el domingo.',
      slots: 4,
      status: 'open',
      participants: [
        { userId: 'p-1', joinedAt: '2026-12-10T10:00:00.000Z' },
        { userId: 7, joinedAt: '2026-12-10T10:00:00.000Z' },
        null,
      ],
    });

    expect(call).toMatchObject({
      id: 'call-9',
      establishmentId: '',
      createdAt: '',
      joinedCount: 1,
      remainingSlots: 3,
      participants: [{ userId: 'p-1', joinedAt: '2026-12-10T10:00:00.000Z' }],
    });
    expect(call).not.toHaveProperty('joinedByMe');
    expect(call).not.toHaveProperty('organizedByMe');
    expect(call).not.toHaveProperty('bookingId');
  });

  it('nunca deja cupos negativos cuando hay más anotados que puestos', () => {
    const call = normalizeCall({
      id: 'call-9',
      description: 'Sin cupos.',
      slots: 1,
      status: 'closed',
      participants: [
        { userId: 'p-1', joinedAt: '2026-12-10T10:00:00.000Z' },
        { userId: 'p-2', joinedAt: '2026-12-10T10:00:00.000Z' },
      ],
    });

    expect(call?.joinedCount).toBe(2);
    expect(call?.remainingSlots).toBe(0);
  });

  it('rechaza el detalle si el API devuelve una fila inválida', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: { id: 'call-1' },
    }));

    await expect(fetchCall('call-1')).rejects.toMatchObject({
      status: 502,
      code: 'CALL_CONTRACT_INVALID',
    });
  });

  it('solo acepta páginas con lista de items', () => {
    expect(() => normalizeCallPage(null)).toThrow(/listado de convocatorias/);
    expect(normalizeCallPage({ items: [null], hasMore: 'sí' })).toEqual({
      items: [],
      nextCursor: null,
      hasMore: true,
    });
  });
});

describe('convocatorias: copy de errores completo', () => {
  const at = (status: number, code = 'ERROR') =>
    new ApiError(status, { status, code, message: 'mensaje crudo' });

  it('distingue el listado de las acciones al no haber ApiError', () => {
    expect(callErrorMessage(new Error('x'), 'list')).toBe(
      'No pudimos cargar las convocatorias. Intenta de nuevo.',
    );
    expect(callErrorMessage('x', 'create')).toBe(
      'No pudimos completar la solicitud. Intenta de nuevo.',
    );
  });

  it('traduce la red caída y la sesión expirada', () => {
    expect(callErrorMessage(at(0), 'list')).toBe(
      'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
    );
    expect(callErrorMessage(at(401), 'join')).toBe(
      'Tu sesión expiró. Vuelve a iniciar sesión.',
    );
  });

  it('traduce los códigos de reserva, estado y validación', () => {
    expect(callErrorMessage(at(404, 'BOOKING_NOT_FOUND'), 'create')).toBe(
      'Esa reserva no está entre las tuyas.',
    );
    expect(callErrorMessage(at(409, 'CALL_NOT_OPEN'), 'join')).toBe(
      'La convocatoria ya cerró.',
    );
    expect(callErrorMessage(at(404, 'CALL_NOT_FOUND'), 'join')).toBe(
      'Esa convocatoria ya no existe.',
    );
    expect(callErrorMessage(at(400, 'VALIDATION_ERROR'), 'create')).toBe(
      'Revisa la descripción y los cupos.',
    );
  });

  it('cae a la frase genérica según la acción para códigos desconocidos', () => {
    expect(callErrorMessage(at(400, 'OTRO'), 'list')).toBe(
      'No pudimos cargar las convocatorias. Intenta de nuevo.',
    );
    expect(callErrorMessage(at(400, 'OTRO'), 'join')).toBe(
      'No pudimos completar la solicitud. Intenta de nuevo.',
    );
  });
});
