/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import type { Competition } from '../api/eventos';
import {
  applyEventType,
  applySport,
  blockRange,
  buildBlockInput,
  buildCompetitionInput,
  competitionFormDefaults,
  competitionToForm,
  conflictMessage,
  currencyDecimals,
  formatBlockRange,
  formatEventFee,
  localInputToIso,
  parseFeeToMinor,
  sportPreset,
} from './model';

const SPORTS = [
  { id: 'sport-futbol', code: 'futbol', name: 'Fútbol' },
  { id: 'sport-padel', code: 'padel', name: 'Pádel' },
];

function baseValues() {
  return competitionFormDefaults({
    sports: SPORTS,
    sportId: SPORTS[0].id,
    currency: 'COP',
  });
}

describe('eventos/model presets', () => {
  it('elige modalidad, duración y marcador por deporte', () => {
    expect(sportPreset('futbol')).toMatchObject({
      modality: 'teams',
      matchDurationMinutes: 90,
      score: 'goals',
    });
    expect(sportPreset('padel')).toMatchObject({
      modality: 'individual',
      score: 'sets',
    });
    expect(sportPreset('ajedrez')).toMatchObject({ modality: 'teams' });
  });

  it('cambia el preset al cambiar de deporte sin tocar el nombre', () => {
    const values = { ...baseValues(), name: 'Copa' };
    const next = applySport(values, SPORTS[1]);
    expect(next.name).toBe('Copa');
    expect(next.sportId).toBe('sport-padel');
    expect(next.modality).toBe('individual');
    expect(next.duration).toBe('60');
  });

  it('un partido único usa una sola fase', () => {
    const torneo = baseValues();
    const partido = applyEventType(torneo, 'partido');
    expect(partido.phases).toBe('Partido único');
    expect(applyEventType(partido, 'torneo').phases).toContain('grupos');
  });
});

describe('eventos/model importes', () => {
  it('formatea la unidad mínima según la moneda', () => {
    expect(currencyDecimals('COP')).toBe(0);
    expect(currencyDecimals('USD')).toBe(2);
    expect(formatEventFee('50000', 'COP')).toBe('50.000');
    expect(formatEventFee(5000, 'USD')).toBe('50,00');
    expect(formatEventFee('nope', 'COP')).toBe('—');
  });

  it('acepta separadores de miles en monedas sin decimales', () => {
    expect(parseFeeToMinor('50.000', 'COP')).toEqual({ minor: 50000 });
    expect(parseFeeToMinor('50,000', 'COP')).toEqual({ minor: 50000 });
    expect(parseFeeToMinor('', 'COP')).toEqual({ minor: 0 });
    expect(parseFeeToMinor('12.5', 'COP')).toEqual({
      error: 'El costo debe ser un entero en pesos, sin decimales.',
    });
  });

  it('convierte dólares con dos decimales', () => {
    expect(parseFeeToMinor('50,25', 'USD')).toEqual({ minor: 5025 });
    expect(parseFeeToMinor('1.234', 'USD')).toEqual({
      error: 'El costo admite como máximo dos decimales.',
    });
  });
});

describe('eventos/model formulario de competencia', () => {
  it('crea el cuerpo mínimo sin campos que la API vieja no conoce', () => {
    const values = {
      ...baseValues(),
      name: 'Copa Verano',
      fee: '50000',
      startsAt: '2027-01-10T09:00',
      endsAt: '2027-01-20T18:00',
    };
    const { errors, input } = buildCompetitionInput(values, {
      extraVenueIds: [],
      currency: 'COP',
    });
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
      name: 'Copa Interna',
      visibility: 'private' as const,
      fee: '0',
    };
    const { input } = buildCompetitionInput(values, {
      extraVenueIds: ['est-2'],
      currency: 'COP',
    });
    expect(input?.visibility).toBe('private');
    expect(input?.venueEstablishmentIds).toEqual(['est-2']);
  });

  it('rechaza fechas invertidas y cierres posteriores al inicio', () => {
    const inverted = buildCompetitionInput(
      {
        ...baseValues(),
        name: 'Copa',
        startsAt: '2027-02-10T09:00',
        endsAt: '2027-02-01T09:00',
      },
      { extraVenueIds: [], currency: 'COP' },
    );
    expect(inverted.input).toBeNull();
    expect(inverted.errors.dates).toMatch(/terminar después/);

    const lateClose = buildCompetitionInput(
      {
        ...baseValues(),
        name: 'Copa',
        startsAt: '2027-02-01T09:00',
        registrationClosesAt: '2027-02-02T09:00',
      },
      { extraVenueIds: [], currency: 'COP' },
    );
    expect(lateClose.errors.dates).toMatch(/cerrar antes/);
  });

  it('valida nombre, deporte, duración y fases', () => {
    const { errors } = buildCompetitionInput(
      { ...baseValues(), name: 'ab', sportId: '', duration: '2', phases: ' ' },
      { extraVenueIds: [], currency: 'COP' },
    );
    expect(errors.name).toBeTruthy();
    expect(errors.sportId).toBeTruthy();
    expect(errors.duration).toBeTruthy();
    expect(errors.phases).toBeTruthy();
  });

  it('precarga la edición y detecta el partido único', () => {
    const competition: Competition = {
      id: 'c1',
      establishmentId: 'est-1',
      sport: SPORTS[1],
      name: 'Máster',
      modality: 'individual',
      status: 'published',
      visibility: 'public',
      registrationFeeMinor: '50000',
      currency: 'COP',
      tiebreakCriteria: ['puntos'],
      matchDurationMinutes: 60,
      phases: ['Partido único'],
      prize: null,
      rules: 'Reglas',
      registrationClosesAt: '2027-01-01T12:00:00.000Z',
      startsAt: null,
      endsAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const form = competitionToForm(competition, 'COP');
    expect(form.type).toBe('partido');
    expect(form.fee).toBe('50000');
    expect(form.rules).toBe('Reglas');
    expect(form.registrationClosesAt).toMatch(/^2027-01-01T/);
  });

  it('escribe y precarga las fechas en el reloj de la sede', () => {
    const built = buildCompetitionInput(
      {
        ...baseValues(),
        name: 'Copa Bogotá',
        startsAt: '2027-02-01T09:00',
        registrationClosesAt: '2027-01-20T20:00',
      },
      { extraVenueIds: [], currency: 'COP', timeZone: 'America/Bogota' },
    );
    // 09:00 en Bogotá son las 14:00Z: la sede manda, no el navegador.
    expect(built.errors).toEqual({});
    expect(built.input?.startsAt).toBe('2027-02-01T14:00:00.000Z');
    expect(built.input?.registrationClosesAt).toBe('2027-01-21T01:00:00.000Z');
  });

  it('los helpers sin sede conservan el respaldo del navegador', () => {
    expect(localInputToIso('2027-02-01T09:00')).toBe(
      new Date('2027-02-01T09:00').toISOString(),
    );
    expect(localInputToIso('2027-02-01T09:00', 'America/Bogota')).toBe(
      '2027-02-01T14:00:00.000Z',
    );
    expect(localInputToIso('', 'America/Bogota')).toBeUndefined();
  });

  it('rechaza una hora que el cambio de horario borra en la sede', () => {
    // 2027-03-14: en Nueva York el reloj salta de 02:00 a 03:00, así que las
    // dos y media no existen. Guardarla movería el inicio a otra hora.
    const skipped = buildCompetitionInput(
      { ...baseValues(), name: 'Copa DST', startsAt: '2027-03-14T02:30' },
      { extraVenueIds: [], currency: 'COP', timeZone: 'America/New_York' },
    );
    expect(skipped.input).toBeNull();
    expect(skipped.errors.dates).toMatch(/no existe en el reloj de la sede/);
    expect(localInputToIso('2027-03-14T02:30', 'America/New_York')).toBeUndefined();

    // La misma hora en una sede sin salto de horario se guarda tal cual.
    const bogota = buildCompetitionInput(
      { ...baseValues(), name: 'Copa DST', startsAt: '2027-03-14T02:30' },
      { extraVenueIds: [], currency: 'COP', timeZone: 'America/Bogota' },
    );
    expect(bogota.errors).toEqual({});
    expect(bogota.input?.startsAt).toBe('2027-03-14T07:30:00.000Z');

    // Una hora imposible del calendario conserva el mensaje genérico.
    const invalid = buildCompetitionInput(
      { ...baseValues(), name: 'Copa DST', startsAt: '2027-03-14T99:99' },
      { extraVenueIds: [], currency: 'COP', timeZone: 'America/New_York' },
    );
    expect(invalid.errors.dates).toBe('La fecha de inicio no es válida.');
  });

  it('precarga la edición en el reloj de la sede', () => {
    const competition: Competition = {
      id: 'c9',
      establishmentId: 'est-1',
      sport: SPORTS[0],
      name: 'Copa',
      modality: 'teams',
      status: 'draft',
      visibility: 'public',
      registrationFeeMinor: '0',
      currency: 'COP',
      tiebreakCriteria: [],
      matchDurationMinutes: 90,
      phases: ['grupos'],
      prize: null,
      rules: null,
      registrationClosesAt: null,
      startsAt: '2027-02-01T14:00:00.000Z',
      endsAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    expect(competitionToForm(competition, 'COP', 'America/Bogota').startsAt).toBe(
      '2027-02-01T09:00',
    );
  });
});

describe('eventos/model bloques de calendario', () => {
  it('compone el rango ISO del bloque', () => {
    const range = blockRange('2027-03-05', '10:00', '11:30');
    expect(range).not.toBeNull();
    expect(new Date(range!.endsAt).getTime()).toBeGreaterThan(
      new Date(range!.startsAt).getTime(),
    );
    expect(blockRange('2027-03-05', '11:00', '10:00')).toBeNull();
    expect(blockRange('', '10:00', '11:00')).toBeNull();
  });

  it('interpreta la hora del bloque en la zona de la sede', () => {
    const range = blockRange('2027-03-05', '10:00', '11:30', 'America/Bogota');
    expect(range).toEqual({
      startsAt: '2027-03-05T15:00:00.000Z',
      endsAt: '2027-03-05T16:30:00.000Z',
    });
    // Sin zona publicada cae al reloj del navegador, pero nunca acepta basura.
    expect(blockRange('2027-02-31', '10:00', '11:00', 'America/Bogota')).toBeNull();
    expect(blockRange('2027-03-05', '24:00', '25:00', 'America/Bogota')).toBeNull();
  });

  it('exige partido, sede, cancha y fecha', () => {
    const { errors, input } = buildBlockInput({
      matchId: '',
      establishmentId: '',
      spaceId: '',
      date: '',
      startsAt: '10:00',
      endsAt: '11:00',
    });
    expect(input).toBeNull();
    expect(errors.matchId).toBeTruthy();
    expect(errors.establishmentId).toBeTruthy();
    expect(errors.spaceId).toBeTruthy();
    expect(errors.date).toBeTruthy();
  });

  it('arma la entrada que espera la API', () => {
    const { input, errors } = buildBlockInput({
      matchId: 'match-1',
      establishmentId: 'est-2',
      spaceId: 'space-9',
      date: '2027-03-05',
      startsAt: '10:00',
      endsAt: '11:30',
    });
    expect(errors).toEqual({});
    expect(input?.establishmentId).toBe('est-2');
    expect(input?.spaceId).toBe('space-9');
  });

  it('explica el conflicto sin perder datos, en la zona de la sede', () => {
    const message = conflictMessage(
      {
        spaceId: 'space-9',
        startsAt: '2027-03-05T10:00:00.000Z',
        endsAt: '2027-03-05T11:00:00.000Z',
        occupiedBy: 'match',
        occupyingBookingId: 'bk-1',
        occupyingMatchId: 'match-2',
        occupyingStartsAt: '2027-03-05T10:00:00.000Z',
        occupyingEndsAt: '2027-03-05T11:30:00.000Z',
        occupyingPublicCode: 'EV123',
      },
      'America/Bogota',
    );
    expect(message).toContain('otro partido');
    expect(message).toContain('EV123');
    // 10:00Z en Bogotá son las 05:00: la prueba ya no depende de la zona del
    // proceso que ejecuta vitest.
    expect(message).toContain('05:00');
    expect(
      formatBlockRange(
        '2027-03-05T10:00:00.000Z',
        '2027-03-05T11:30:00.000Z',
        'America/Bogota',
      ),
    ).toContain('05:00–06:30');
  });
});
