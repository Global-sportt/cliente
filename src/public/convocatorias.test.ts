import { describe, expect, it } from 'vitest';
import {
  canJoin,
  convocatoriaState,
  convocatoriaStateLabel,
  formatConvocatoriaDate,
  hasJoined,
  isOrganizer,
  joinReasonMessage,
  slotsLeft,
  validateConvocatoriaDraft,
  type Convocatoria,
} from './convocatorias';

function convocatoria(overrides: Partial<Convocatoria> = {}): Convocatoria {
  return {
    id: 'call-1',
    establishmentId: 'est-1',
    description: 'Busco jugadores para completar la cancha.',
    slots: 4,
    status: 'open',
    joinedCount: 0,
    remainingSlots: 4,
    createdAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('reglas de convocatorias', () => {
  it('usa los cupos y el estado que sirve el API', () => {
    const open = convocatoria({ joinedCount: 1, remainingSlots: 3 });
    expect(slotsLeft(open)).toBe(3);
    expect(convocatoriaState(open)).toBe('open');

    const full = convocatoria({ joinedCount: 4, remainingSlots: 0 });
    expect(slotsLeft(full)).toBe(0);
    expect(convocatoriaState(full)).toBe('full');
    expect(convocatoriaStateLabel('full')).toBe('Cupos completos');

    const closed = convocatoria({ status: 'closed' });
    expect(convocatoriaState(closed)).toBe('closed');
    expect(convocatoriaStateLabel('closed')).toBe('Cerrada');
    expect(convocatoriaStateLabel('open')).toBe('Abierta');

    const cancelled = convocatoria({ status: 'cancelled', remainingSlots: 4 });
    expect(convocatoriaState(cancelled)).toBe('closed');
  });

  it('lee las marcas del solicitante que trae el listado', () => {
    expect(isOrganizer(convocatoria({ organizedByMe: true }), 'u1')).toBe(true);
    expect(isOrganizer(convocatoria({ organizedByMe: false }), 'u1')).toBe(false);
    expect(hasJoined(convocatoria({ joinedByMe: true }), 'u1')).toBe(true);
    expect(hasJoined(convocatoria({ joinedByMe: false }), 'u1')).toBe(false);
  });

  it('cae al detalle cuando la fila no trae las marcas', () => {
    const detail = convocatoria({
      createdByUserId: 'organizer',
      participants: [{ userId: 'player', joinedAt: '2026-12-10T11:00:00.000Z' }],
    });

    expect(isOrganizer(detail, 'organizer')).toBe(true);
    expect(isOrganizer(detail, 'player')).toBe(false);
    expect(hasJoined(detail, 'player')).toBe(true);
    expect(hasJoined(detail, 'otro')).toBe(false);
  });

  it('impide unirse al organizador, dos veces, llena o cerrada', () => {
    expect(canJoin(convocatoria({ organizedByMe: true }), 'u1')).toEqual({
      ok: false,
      reason: 'OWNER',
    });
    expect(canJoin(convocatoria({ joinedByMe: true }), 'u1')).toEqual({
      ok: false,
      reason: 'ALREADY_JOINED',
    });
    expect(
      canJoin(convocatoria({ joinedCount: 4, remainingSlots: 0 }), 'u1'),
    ).toEqual({ ok: false, reason: 'FULL' });
    expect(canJoin(convocatoria({ status: 'closed' }), 'u1')).toEqual({
      ok: false,
      reason: 'CLOSED',
    });
    expect(canJoin(convocatoria(), 'u1')).toEqual({ ok: true });
  });

  it('valida descripción y cupos con los límites del API', () => {
    expect(validateConvocatoriaDraft({ description: 'corta', slots: 3 })).toEqual({
      description: expect.stringContaining('al menos'),
    });
    expect(
      validateConvocatoriaDraft({
        description: 'Descripción suficientemente larga',
        slots: 0,
      }),
    ).toEqual({ slots: expect.stringContaining('entre 1 y 50') });
    expect(
      validateConvocatoriaDraft({
        description: 'Descripción suficientemente larga',
        slots: 6,
      }),
    ).toEqual({});
  });

  it('traduce motivos y fechas', () => {
    expect(joinReasonMessage('FULL')).toBe('Ya no quedan cupos.');
    expect(joinReasonMessage('OWNER')).toContain('lanzaste tú');
    expect(formatConvocatoriaDate('no-es-fecha')).toBe('');
    expect(formatConvocatoriaDate('2030-01-01T15:00:00.000Z', 'UTC')).toContain(
      'ene',
    );
  });
});
