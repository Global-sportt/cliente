import {
  sampleData,
  convocatoria,
  makeConvocatoria,
  makeConvocatoria2,
  makeClosedConvocatoria,
  makeCancelledConvocatoria,
  makeConvocatoria3,
  makeConvocatoria4,
  makeConvocatoria5,
  makeConvocatoria6,
  makeConvocatoria7,
  makeValidateConvocatoriaDraft,
  makeValidateConvocatoriaDraft2,
  makeValidateConvocatoriaDraft3,
  mockFormatConvocatoriaDate,
} from './mocks/convocatorias.mock';
import { describe, expect, it } from 'vitest';
import { canJoin, convocatoriaState, convocatoriaStateLabel, formatConvocatoriaDate, hasJoined, isOrganizer, joinReasonMessage, slotsLeft, validateConvocatoriaDraft } from '../../src/public/convocatorias';

describe('reglas de convocatorias', () => {
  it('usa los cupos y el estado que sirve el API', () => {
    const open = convocatoria(makeConvocatoria());
    expect(slotsLeft(open)).toBe(3);
    expect(convocatoriaState(open)).toBe('open');

    const full = convocatoria(makeConvocatoria2());
    expect(slotsLeft(full)).toBe(0);
    expect(convocatoriaState(full)).toBe('full');
    expect(convocatoriaStateLabel(sampleData.full)).toBe('Cupos completos');

    const closed = convocatoria(makeClosedConvocatoria());
    expect(convocatoriaState(closed)).toBe('closed');
    expect(convocatoriaStateLabel(sampleData.closed)).toBe('Cerrada');
    expect(convocatoriaStateLabel(sampleData.open)).toBe('Abierta');

    const cancelled = convocatoria(makeCancelledConvocatoria());
    expect(convocatoriaState(cancelled)).toBe('closed');
  });

  it('lee las marcas del solicitante que trae el listado', () => {
    expect(isOrganizer(convocatoria(makeConvocatoria3()), sampleData.u1Id)).toBe(true);
    expect(isOrganizer(convocatoria(makeConvocatoria4()), sampleData.u1Id)).toBe(false);
    expect(hasJoined(convocatoria(makeConvocatoria5()), sampleData.u1Id)).toBe(true);
    expect(hasJoined(convocatoria(makeConvocatoria6()), sampleData.u1Id)).toBe(false);
  });

  it('cae al detalle cuando la fila no trae las marcas', () => {
    const detail = convocatoria(makeConvocatoria7());

    expect(isOrganizer(detail, sampleData.organizer)).toBe(true);
    expect(isOrganizer(detail, sampleData.player)).toBe(false);
    expect(hasJoined(detail, sampleData.player)).toBe(true);
    expect(hasJoined(detail, sampleData.otro)).toBe(false);
  });

  it('impide unirse al organizador, dos veces, llena o cerrada', () => {
    expect(canJoin(convocatoria(makeConvocatoria3()), sampleData.u1Id)).toEqual({
      ok: false,
      reason: 'OWNER',
    });
    expect(canJoin(convocatoria(makeConvocatoria5()), sampleData.u1Id)).toEqual({
      ok: false,
      reason: 'ALREADY_JOINED',
    });
    expect(
      canJoin(convocatoria(makeConvocatoria2()), sampleData.u1Id),
    ).toEqual({ ok: false, reason: 'FULL' });
    expect(canJoin(convocatoria(makeClosedConvocatoria()), sampleData.u1Id)).toEqual({
      ok: false,
      reason: 'CLOSED',
    });
    expect(canJoin(convocatoria(), sampleData.u1Id)).toEqual({ ok: true });
  });

  it('valida descripción y cupos con los límites del API', () => {
    expect(validateConvocatoriaDraft(makeValidateConvocatoriaDraft())).toEqual({
      description: expect.stringContaining('al menos'),
    });
    expect(
      validateConvocatoriaDraft(makeValidateConvocatoriaDraft2()),
    ).toEqual({ slots: expect.stringContaining('entre 1 y 50') });
    expect(
      validateConvocatoriaDraft(makeValidateConvocatoriaDraft3()),
    ).toEqual({});
  });

  it('traduce motivos y fechas', () => {
    expect(joinReasonMessage(sampleData.full2)).toBe('Ya no quedan cupos.');
    expect(joinReasonMessage(sampleData.owner)).toContain('lanzaste tú');
    expect(formatConvocatoriaDate(sampleData.noEsFecha)).toBe('');
    expect(formatConvocatoriaDate(mockFormatConvocatoriaDate, sampleData.currencyUTC)).toContain(
      'ene',
    );
  });
});
