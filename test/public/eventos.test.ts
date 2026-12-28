import {
  sampleData,
  mockRegistrationPath,
  mockStart,
  mockEnd,
  makeOpen,
  makeEventFilterOptions,
  makeEventFilterOptions2,
} from './mocks/eventos.mock';
import { describe, expect, it } from 'vitest';
import {
  PUBLIC_EVENTS_PATH,
  eventFilterOptions,
  eventRegistrationLabel,
  eventScheduleLabel,
  eventSlotsLabel,
  publicEventCta,
  publicEventPath,
  readEventFilters,
  registrationPath,
} from '../../src/public/eventos';

describe('rutas públicas de eventos', () => {
  it('codifica el id y no colisiona con el portal autenticado', () => {
    expect(publicEventPath(sampleData.ev12)).toBe('/eventos-publicos/ev%201%2F2');
    expect(PUBLIC_EVENTS_PATH).not.toBe('/eventos');
    expect(registrationPath(mockRegistrationPath)).toBe('/eventos/ev-1');
  });
});

describe('eventScheduleLabel', () => {
  it('describe el rango publicado sin inventar fechas ausentes', () => {
    const start = mockStart;
    const end = mockEnd;

    expect(eventScheduleLabel(start, end)).toContain('→');
    expect(eventScheduleLabel(start, null)).not.toContain('→');
    expect(eventScheduleLabel(start, start)).not.toContain('→');
    expect(eventScheduleLabel(null, null)).toBe('La sede aún no publica la fecha');
    expect(eventScheduleLabel(null, end)).toMatch(/^Cierra /);
  });
});

describe('eventSlotsLabel', () => {
  it('distingue cupos informados, agotados y no publicados', () => {
    expect(eventSlotsLabel(null)).toBe('La sede no publica cupos disponibles');
    expect(eventSlotsLabel(sampleData.zero)).toBe('Sin cupos disponibles');
    expect(eventSlotsLabel(sampleData.eventSlotsLabelValue)).toBe('1 cupo disponible');
    expect(eventSlotsLabel(sampleData.eventSlotsLabelValue2)).toBe('7 cupos disponibles');
  });
});

describe('eventRegistrationLabel', () => {
  it('explica el cierre por estado o por falta de cupos', () => {
    expect(eventRegistrationLabel(false, sampleData.eventRegistrationLabelValue)).toBe('Inscripción cerrada');
    expect(eventRegistrationLabel(true, sampleData.zero)).toBe(
      'Inscripción cerrada por falta de cupos',
    );
    expect(eventRegistrationLabel(true, null)).toBe('Inscripción abierta');
  });
});

describe('publicEventCta', () => {
  const open = makeOpen();

  it('sin sesión pide login y guarda el evento como destino', () => {
    expect(publicEventCta(open, false)).toEqual({
      kind: 'login',
      label: 'Inicia sesión para inscribirte',
      to: '/login',
      state: { from: '/eventos-publicos/ev-1' },
    });
  });

  it('con sesión enlaza el flujo real de inscripción', () => {
    expect(publicEventCta(open, true)).toEqual({
      kind: 'register',
      label: 'Inscribirme',
      to: '/eventos/ev-1',
    });
  });

  it('no ofrece acción cuando la API cerró la inscripción', () => {
    expect(publicEventCta({ ...open, registrationOpen: false }, true)).toEqual({
      kind: 'closed',
      label: 'Inscripción cerrada',
      to: null,
    });
  });

  it('no ofrece acción cuando no quedan cupos', () => {
    expect(publicEventCta({ ...open, remainingSlots: 0 }, false)).toEqual({
      kind: 'closed',
      label: 'Sin cupos disponibles',
      to: null,
    });
  });
});

describe('filtros leídos de la URL', () => {
  it('recorta ciudad y deporte y trata los vacíos como «todos»', () => {
    expect(
      readEventFilters(new URLSearchParams('city=%20Cali%20&sport=')),
    ).toEqual({ city: 'Cali', sport: '' });
    expect(readEventFilters(new URLSearchParams())).toEqual({ city: '', sport: '' });
  });

  it('agrega el filtro activo a las opciones aunque ya no aparezca', () => {
    expect(eventFilterOptions(makeEventFilterOptions(), sampleData.medellin)).toEqual([
      'Medellín',
      'Bogotá',
      'Cali',
    ]);
    expect(eventFilterOptions(makeEventFilterOptions2(), sampleData.cali)).toEqual(['Cali']);
    expect(eventFilterOptions([], sampleData.emptyText)).toEqual([]);
  });
});
