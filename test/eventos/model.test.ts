/** @vitest-environment node */
import {
  sampleData,
  SPORTS,
  baseValues,
  makeValues,
  makeValues2,
  makeCompetitionInputInput,
  makeCompetitionInputInput2,
  makeCompetitionInputInput3,
  makeCompetitionInputInput4,
  makeCompetitionInputInput5,
  makeCompetitionInputInput6,
  mockId,
  mockEstablishmentId,
  makeTiebreakCriteria,
  makePhases,
  mockRegistrationClosesAt,
  mockCreatedAt,
  makeCompetitionInputInput7,
  makeCompetitionInputInput8,
  mockLocalInputToIso,
  makeCompetitionInputInput9,
  makeCompetitionInputInput10,
  mockLocalInputToIso2,
  makeCompetitionInputInput11,
  mockId2,
  makePhases2,
  mockStartsAt,
  mockBlockRange,
  mockBlockRange2,
  makeBlockInputInput,
  makeBlockInputInput2,
  makeConflictMessage,
  mockFormatBlockRange,
  mockFormatBlockRange2,
} from './mocks/model.mock';
import { describe, expect, it } from 'vitest';
import type { Competition } from '../../src/api/eventos';
import { applyEventType, applySport, blockRange, buildBlockInput, buildCompetitionInput, competitionToForm, conflictMessage, currencyDecimals, formatBlockRange, formatEventFee, localInputToIso, parseFeeToMinor, sportPreset } from '../../src/eventos/model';

describe('eventos/model presets', () => {
  it('elige modalidad, duración y marcador por deporte', () => {
    expect(sportPreset(sampleData.futbol)).toMatchObject({
      modality: 'teams',
      matchDurationMinutes: 90,
      score: 'goals',
    });
    expect(sportPreset(sampleData.padel)).toMatchObject({
      modality: 'individual',
      score: 'sets',
    });
    expect(sportPreset(sampleData.ajedrez)).toMatchObject({ modality: 'teams' });
  });

  it('cambia el preset al cambiar de deporte sin tocar el nombre', () => {
    const values = makeValues();
    const next = applySport(values, SPORTS[1]);
    expect(next.name).toBe('Copa');
    expect(next.sportId).toBe('sport-padel');
    expect(next.modality).toBe('individual');
    expect(next.duration).toBe('60');
  });

  it('un partido único usa una sola fase', () => {
    const torneo = baseValues();
    const partido = applyEventType(torneo, sampleData.partido);
    expect(partido.phases).toBe('Partido único');
    expect(applyEventType(partido, sampleData.torneo).phases).toContain('grupos');
  });
});

describe('eventos/model importes', () => {
  it('formatea la unidad mínima según la moneda', () => {
    expect(currencyDecimals(sampleData.currencyCOP)).toBe(0);
    expect(currencyDecimals(sampleData.currencyUSD)).toBe(2);
    expect(formatEventFee(sampleData.amountInput, sampleData.currencyCOP)).toBe('50.000');
    expect(formatEventFee(sampleData.formatEventFeeValue, sampleData.currencyUSD)).toBe('50,00');
    expect(formatEventFee(sampleData.nope, sampleData.currencyCOP)).toBe('—');
  });

  it('acepta separadores de miles en monedas sin decimales', () => {
    expect(parseFeeToMinor(sampleData.amountWithPoint, sampleData.currencyCOP)).toEqual({ minor: 50000 });
    expect(parseFeeToMinor(sampleData.amountWithComma, sampleData.currencyCOP)).toEqual({ minor: 50000 });
    expect(parseFeeToMinor(sampleData.emptyText, sampleData.currencyCOP)).toEqual({ minor: 0 });
    expect(parseFeeToMinor(sampleData.amountWithPoint2, sampleData.currencyCOP)).toEqual({
      error: 'El costo debe ser un entero en pesos, sin decimales.',
    });
  });

  it('convierte dólares con dos decimales', () => {
    expect(parseFeeToMinor(sampleData.amountWithComma2, sampleData.currencyUSD)).toEqual({ minor: 5025 });
    expect(parseFeeToMinor(sampleData.amountWithPoint3, sampleData.currencyUSD)).toEqual({
      error: 'El costo admite como máximo dos decimales.',
    });
  });

  it('conserva la precisión con importes grandes en monedas de tres decimales', () => {
    expect(parseFeeToMinor('8796093022208.001', 'KWD')).toEqual({ minor: 8796093022208001 });
    expect(parseFeeToMinor('9999999999999999.999', 'KWD')).toEqual({
      error: 'El costo no es un monto válido.',
    });
  });
});

describe('eventos/model formulario de competencia', () => {
  it('crea el cuerpo mínimo sin campos que la API vieja no conoce', () => {
    const values = makeValues2();
    const { errors, input } = buildCompetitionInput(values, makeCompetitionInputInput());
    expect(errors).toEqual({});
    expect(input).toMatchObject({
      name: 'Copa Verano',
      sportId: 'sport-futbol',
      modality: 'teams',
      registrationFeeMinor: 50000,
      currency: 'COP',
      phases: ['grupos', 'semifinal', 'final'],
    });
    expect(input).not.toHaveProperty('visibility');
    expect(input).not.toHaveProperty('venueEstablishmentIds');
  });

  it('envía visibilidad privada y sedes extra cuando se eligen', () => {
    const values = {
      ...baseValues(),
      name: sampleData.name,
      visibility: 'private' as const,
      fee: sampleData.fee,
    };
    const { input } = buildCompetitionInput(values, makeCompetitionInputInput2());
    expect(input?.visibility).toBe('private');
    expect(input?.venueEstablishmentIds).toEqual(['est-2']);
  });

  it('rechaza fechas invertidas y cierres posteriores al inicio', () => {
    const inverted = buildCompetitionInput(
      makeCompetitionInputInput3(),
      makeCompetitionInputInput4(),
    );
    expect(inverted.input).toBeNull();
    expect(inverted.errors.dates).toMatch(/terminar después/);

    const lateClose = buildCompetitionInput(
      makeCompetitionInputInput5(),
      makeCompetitionInputInput4(),
    );
    expect(lateClose.errors.dates).toMatch(/cerrar antes/);
  });

  it('valida nombre, deporte, duración y fases', () => {
    const { errors } = buildCompetitionInput(
      makeCompetitionInputInput6(),
      makeCompetitionInputInput4(),
    );
    expect(errors.name).toBeTruthy();
    expect(errors.sportId).toBeTruthy();
    expect(errors.duration).toBeTruthy();
    expect(errors.phases).toBeTruthy();
  });

  it('precarga la edición y detecta el partido único', () => {
    const competition: Competition = {
      id: mockId,
      establishmentId: mockEstablishmentId,
      sport: SPORTS[1],
      name: sampleData.name2,
      modality: 'individual',
      status: sampleData.status,
      visibility: 'public',
      registrationFeeMinor: sampleData.amountInput,
      currency: sampleData.currencyCOP,
      tiebreakCriteria: makeTiebreakCriteria(),
      matchDurationMinutes: 60,
      phases: makePhases(),
      prize: null,
      rules: 'Reglas',
      registrationClosesAt: mockRegistrationClosesAt,
      startsAt: null,
      endsAt: null,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    };
    const form = competitionToForm(competition, sampleData.currencyCOP);
    expect(form.type).toBe('partido');
    expect(form.fee).toBe('50000');
    expect(form.rules).toBe('Reglas');
    expect(form.registrationClosesAt).toMatch(/^2027-01-01T/);
  });

  it('escribe y precarga las fechas en el reloj de la sede', () => {
    const built = buildCompetitionInput(
      makeCompetitionInputInput7(),
      makeCompetitionInputInput8(),
    );
    // 09:00 en Bogotá son las 14:00Z: la sede manda, no el navegador.
    expect(built.errors).toEqual({});
    expect(built.input?.startsAt).toBe('2027-02-01T14:00:00.000Z');
    expect(built.input?.registrationClosesAt).toBe('2027-01-21T01:00:00.000Z');
  });

  it('los helpers sin sede conservan el respaldo del navegador', () => {
    expect(localInputToIso(mockLocalInputToIso)).toBe(
      new Date('2027-02-01T09:00').toISOString(),
    );
    expect(localInputToIso(mockLocalInputToIso, sampleData.americaBogota)).toBe(
      '2027-02-01T14:00:00.000Z',
    );
    expect(localInputToIso(sampleData.emptyText, sampleData.americaBogota)).toBeUndefined();
  });

  it('rechaza una hora que el cambio de horario borra en la sede', () => {
    // 2027-03-14: en Nueva York el reloj salta de 02:00 a 03:00, así que las
    // dos y media no existen. Guardarla movería el inicio a otra hora.
    const skipped = buildCompetitionInput(
      makeCompetitionInputInput9(),
      makeCompetitionInputInput10(),
    );
    expect(skipped.input).toBeNull();
    expect(skipped.errors.dates).toMatch(/no existe en el reloj de la sede/);
    expect(localInputToIso(mockLocalInputToIso2, sampleData.americaNewYork)).toBeUndefined();

    // La misma hora en una sede sin salto de horario se guarda tal cual.
    const bogota = buildCompetitionInput(
      makeCompetitionInputInput9(),
      makeCompetitionInputInput8(),
    );
    expect(bogota.errors).toEqual({});
    expect(bogota.input?.startsAt).toBe('2027-03-14T07:30:00.000Z');

    // Una hora imposible del calendario conserva el mensaje genérico.
    const invalid = buildCompetitionInput(
      makeCompetitionInputInput11(),
      makeCompetitionInputInput10(),
    );
    expect(invalid.errors.dates).toBe('La fecha de inicio no es válida.');
  });

  it('precarga la edición en el reloj de la sede', () => {
    const competition: Competition = {
      id: mockId2,
      establishmentId: mockEstablishmentId,
      sport: SPORTS[0],
      name: sampleData.name3,
      modality: 'teams',
      status: sampleData.status2,
      visibility: 'public',
      registrationFeeMinor: sampleData.fee,
      currency: sampleData.currencyCOP,
      tiebreakCriteria: [],
      matchDurationMinutes: 90,
      phases: makePhases2(),
      prize: null,
      rules: null,
      registrationClosesAt: null,
      startsAt: mockStartsAt,
      endsAt: null,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    };
    expect(competitionToForm(competition, sampleData.currencyCOP, sampleData.americaBogota).startsAt).toBe(
      '2027-02-01T09:00',
    );
  });
});

describe('eventos/model bloques de calendario', () => {
  it('compone el rango ISO del bloque', () => {
    const range = blockRange(mockBlockRange, sampleData.time, sampleData.time2);
    expect(range).not.toBeNull();
    expect(new Date(range!.endsAt).getTime()).toBeGreaterThan(
      new Date(range!.startsAt).getTime(),
    );
    expect(blockRange(mockBlockRange, sampleData.time3, sampleData.time)).toBeNull();
    expect(blockRange(sampleData.emptyText, sampleData.time, sampleData.time3)).toBeNull();
  });

  it('interpreta la hora del bloque en la zona de la sede', () => {
    const range = blockRange(mockBlockRange, sampleData.time, sampleData.time2, sampleData.americaBogota);
    expect(range).toEqual({
      startsAt: '2027-03-05T15:00:00.000Z',
      endsAt: '2027-03-05T16:30:00.000Z',
    });
    // Sin zona publicada cae al reloj del navegador, pero nunca acepta basura.
    expect(blockRange(mockBlockRange2, sampleData.time, sampleData.time3, sampleData.americaBogota)).toBeNull();
    expect(blockRange(mockBlockRange, sampleData.time4, sampleData.time5, sampleData.americaBogota)).toBeNull();
  });

  it('exige partido, sede, cancha y fecha', () => {
    const { errors, input } = buildBlockInput(makeBlockInputInput());
    expect(input).toBeNull();
    expect(errors.matchId).toBeTruthy();
    expect(errors.establishmentId).toBeTruthy();
    expect(errors.spaceId).toBeTruthy();
    expect(errors.date).toBeTruthy();
  });

  it('arma la entrada que espera la API', () => {
    const { input, errors } = buildBlockInput(makeBlockInputInput2());
    expect(errors).toEqual({});
    expect(input?.establishmentId).toBe('est-2');
    expect(input?.spaceId).toBe('space-9');
  });

  it('explica el conflicto sin perder datos, en la zona de la sede', () => {
    const message = conflictMessage(
      makeConflictMessage(),
      sampleData.americaBogota,
    );
    expect(message).toContain('otro partido');
    expect(message).toContain('EV123');
    // 10:00Z en Bogotá son las 05:00: la prueba ya no depende de la zona del
    // proceso que ejecuta vitest.
    expect(message).toContain('05:00');
    expect(
      formatBlockRange(
        mockFormatBlockRange,
        mockFormatBlockRange2,
        sampleData.americaBogota,
      ),
    ).toContain('05:00–06:30');
  });
});
