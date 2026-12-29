import {
  sampleData,
  booking,
  venue,
  makeActivityFeedInput,
  makeCancelledBuildActivityFeed,
  makeActivityFeedInput2,
  makeActivityFeedInput3,
  mockDate,
  mockFormatRelativeTime,
  mockFormatRelativeTime2,
  mockFormatRelativeTime3,
  mockFormatRelativeTime4,
  mockFormatRelativeTime5,
  mockFormatRelativeTime6,
  mockFormatRelativeTime7,
} from './mocks/activityFeed.mock';
import { describe, expect, it } from 'vitest';

import { buildActivityFeed, formatRelativeTime } from '../../src/dashboard/activityFeed';

describe('buildActivityFeed', () => {
  it('ordena por fecha y limita el resultado', () => {
    const feed = buildActivityFeed(
      makeActivityFeedInput(),
      sampleData.buildActivityFeedValue,
    );

    expect(feed.map((item) => item.id)).toEqual(['new:created', 'mid:created']);
    expect(feed[0].title).toBe('Nueva reserva en Cancha 2');
  });

  it('añade la cancelación con la fecha de actualización', () => {
    const feed = buildActivityFeed(makeCancelledBuildActivityFeed());

    expect(feed.map((item) => item.kind)).toEqual(['cancelled', 'booking']);
    expect(feed[0].title).toBe('Se canceló una reserva en Cancha 1');
  });

  it('agrega la sede para no confundir canchas homónimas', () => {
    const feed = buildActivityFeed(makeActivityFeedInput2());

    expect(feed.map((item) => item.venue)).toEqual(['Sede Sur', 'Sede Norte']);
  });

  it('usa un texto neutro cuando la cancha no está cargada', () => {
    const feed = buildActivityFeed(makeActivityFeedInput3());

    expect(feed[0].title).toBe('Nueva reserva en una cancha');
  });

  it('sin reservas devuelve una lista vacía', () => {
    expect(buildActivityFeed([venue()])).toEqual([]);
  });

  it('un límite negativo no rompe la lista', () => {
    expect(
      buildActivityFeed([venue({ bookings: [booking()] })], -1),
    ).toEqual([]);
  });
});

describe('formatRelativeTime', () => {
  const now = new Date(mockDate);

  it('describe minutos, horas y días', () => {
    expect(formatRelativeTime(mockFormatRelativeTime, now)).toBe('Hace un momento');
    expect(formatRelativeTime(mockFormatRelativeTime2, now)).toBe('Hace 15 min');
    expect(formatRelativeTime(mockFormatRelativeTime3, now)).toBe('Hace 2 h');
    expect(formatRelativeTime(mockFormatRelativeTime4, now)).toBe('Ayer');
    expect(formatRelativeTime(mockFormatRelativeTime5, now)).toBe('Hace 3 días');
  });

  it('con más de un mes usa la fecha corta', () => {
    expect(formatRelativeTime(mockFormatRelativeTime6, now)).toMatch(/oct/);
  });

  it('una fecha futura o inválida no produce texto raro', () => {
    expect(formatRelativeTime(mockFormatRelativeTime7, now)).toBe('Ahora');
    expect(formatRelativeTime(sampleData.noEsFecha, now)).toBe('');
  });
});
