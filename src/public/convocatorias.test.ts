import { describe, expect, it } from 'vitest';
import {
  canJoin,
  convocatoriaState,
  convocatoriaStateLabel,
  formatConvocatoriaDate,
  joinReasonMessage,
  slotsLeft,
  validateConvocatoriaDraft,
  type Convocatoria,
} from './convocatorias';

function convocatoria(overrides: Partial<Convocatoria> = {}): Convocatoria {
  return {
    id: 'convocatoria-1',
    establishmentId: 'est-1',
    bookingId: 'booking-1',
    spaceName: null,
    startsAt: '2030-01-01T15:00:00.000Z',
    description: 'Busco jugadores para completar la cancha.',
    slots: 4,
    participants: [],
    createdByUserId: 'organizer',
    createdAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

const now = new Date('2026-12-13T12:00:00.000Z');

describe('reglas de convocatorias', () => {
  it('calcula cupos y estado', () => {
    const open = convocatoria({ participants: ['a'] });
    expect(slotsLeft(open)).toBe(3);
    expect(convocatoriaState(open, now)).toBe('open');

    const full = convocatoria({ participants: ['a', 'b', 'c', 'd'] });
    expect(slotsLeft(full)).toBe(0);
    expect(convocatoriaState(full, now)).toBe('full');
    expect(convocatoriaStateLabel('full')).toBe('Cupos completos');

    const closed = convocatoria({ startsAt: '2026-12-01T15:00:00.000Z' });
    expect(convocatoriaState(closed, now)).toBe('closed');
    expect(convocatoriaStateLabel('closed')).toBe('Cerrada');
    expect(convocatoriaStateLabel('open')).toBe('Abierta');
  });

  it('impide unirse al organizador, dos veces, llena o cerrada', () => {
    expect(canJoin(convocatoria(), 'organizer', now)).toEqual({
      ok: false,
      reason: 'OWNER',
    });
    expect(
      canJoin(convocatoria({ participants: ['player'] }), 'player', now),
    ).toEqual({ ok: false, reason: 'ALREADY_JOINED' });
    expect(
      canJoin(
        convocatoria({ participants: ['a', 'b', 'c', 'd'] }),
        'player',
        now,
      ),
    ).toEqual({ ok: false, reason: 'FULL' });
    expect(
      canJoin(
        convocatoria({ startsAt: '2026-12-01T15:00:00.000Z' }),
        'player',
        now,
      ),
    ).toEqual({ ok: false, reason: 'CLOSED' });
    expect(canJoin(convocatoria(), 'player', now)).toEqual({ ok: true });
  });

  it('valida descripción y cupos', () => {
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
    expect(
      formatConvocatoriaDate('2030-01-01T15:00:00.000Z', 'UTC'),
    ).toContain('ene');
  });
});
