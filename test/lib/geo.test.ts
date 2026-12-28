import {
  sampleData,
  makeVenueBranding,
  mockSafeImageUrl,
  makeFormatOperatingHours,
  mockNormalizeSlug,
  mockNormalizeSlug2,
  makeFilterLabel,
  makeVenueSports,
} from './mocks/geo.mock';
import { describe, expect, it } from 'vitest';
import {
  cityPath,
  filterLabel,
  formatOperatingHours,
  GLOBAL_SPORT_PRIMARY,
  GLOBAL_SPORT_SECONDARY,
  humanizeSlug,
  normalizeSlug,
  parsePageParam,
  safeImageUrl,
  sportPath,
  venueBranding,
  venueDistanceLabel,
  venuePath,
  venueSportLabel,
  venueSports,
} from '../../src/lib/geo';

describe('venueBranding', () => {
  it('usa la marca Global Sport cuando faltan datos', () => {
    expect(venueBranding({})).toEqual({
      logoUrl: null,
      bannerUrl: null,
      primaryColor: GLOBAL_SPORT_PRIMARY,
      secondaryColor: GLOBAL_SPORT_SECONDARY,
    });
  });

  it('conserva colores hex válidos y descarta valores inválidos', () => {
    expect(
      venueBranding(makeVenueBranding()),
    ).toEqual({
      primaryColor: '#f00',
      secondaryColor: GLOBAL_SPORT_SECONDARY,
      logoUrl: 'https://cdn.example/logo.png',
      bannerUrl: null,
    });
  });
});

describe('safeImageUrl', () => {
  it('acepta http(s) y rutas internas, rechaza esquemas peligrosos', () => {
    expect(safeImageUrl(mockSafeImageUrl)).toBe(
      'https://cdn.example/a.jpg',
    );
    expect(safeImageUrl(sampleData.assetsAJpgRoute)).toBe('/assets/a.jpg');
    expect(safeImageUrl(sampleData.evilExampleAJpgRoute)).toBeNull();
    expect(safeImageUrl(sampleData.dataImagePngBase64Xx)).toBeNull();
    expect(safeImageUrl(sampleData.safeImageUrlInput)).toBeNull();
    expect(safeImageUrl(null)).toBeNull();
  });
});

describe('venueDistanceLabel', () => {
  it('formatea los kilómetros enviados por el servicio', () => {
    expect(venueDistanceLabel(sampleData.venueDistanceLabelValue)).toBe('350 m');
    expect(venueDistanceLabel(sampleData.venueDistanceLabelValue2)).toBe('3,2 km');
    expect(venueDistanceLabel(sampleData.venueDistanceLabelValue3)).toBe('12 km');
  });

  it('no inventa distancia si falta o es inválida', () => {
    expect(venueDistanceLabel(null)).toBeNull();
    expect(venueDistanceLabel(undefined)).toBeNull();
    expect(venueDistanceLabel(Number.NaN)).toBeNull();
    expect(venueDistanceLabel(-1)).toBeNull();
  });
});

describe('formatOperatingHours', () => {
  it('agrupa franjas por día en orden domingo-sábado', () => {
    expect(
      formatOperatingHours(makeFormatOperatingHours()),
    ).toEqual([
      { dayOfWeek: 0, dayName: 'Domingo', ranges: ['08:00–10:00'] },
      {
        dayOfWeek: 1,
        dayName: 'Lunes',
        ranges: ['06:00–12:00', '14:00–22:00'],
      },
    ]);
  });

  it('tolera listas ausentes', () => {
    expect(formatOperatingHours(null)).toEqual([]);
  });
});

describe('rutas y slugs', () => {
  it('construye enlaces codificados', () => {
    expect(venuePath(sampleData.sedeNorte)).toBe('/sedes/sede%20norte');
    expect(cityPath(sampleData.bogota)).toBe('/sedes/ciudad/bogota');
    expect(sportPath(sampleData.futbol)).toBe('/sedes/deporte/futbol');
  });

  it('normaliza y humaniza slugs', () => {
    expect(normalizeSlug(mockNormalizeSlug)).toBe('bogotá');
    expect(normalizeSlug(mockNormalizeSlug2)).toBe('mal%2');
    expect(humanizeSlug(sampleData.sanJoseDelGolf)).toBe('San Jose Del Golf');
  });

  it('usa el nombre del filtro o el slug como respaldo', () => {
    expect(
      filterLabel(makeFilterLabel(), sampleData.futbol),
    ).toBe('Fútbol');
    expect(filterLabel([], sampleData.microFutbol)).toBe('Micro Futbol');
  });
});

describe('parsePageParam', () => {
  it('solo acepta enteros positivos', () => {
    expect(parsePageParam(sampleData.parsePageParamInput)).toBe(3);
    expect(parsePageParam(sampleData.parsePageParamWithPoint)).toBe(3);
    expect(parsePageParam(sampleData.zeroParsePageParam)).toBe(1);
    expect(parsePageParam(sampleData.negativeParsePageParam)).toBe(1);
    expect(parsePageParam(sampleData.x)).toBe(1);
    expect(parsePageParam(null)).toBe(1);
  });
});

describe('venueSports', () => {
  it('limpia, deduplica y conserva el orden', () => {
    expect(venueSports(makeVenueSports())).toEqual([
      'futbol',
      'tenis',
    ]);
    expect(venueSports(null)).toEqual([]);
  });

  it('traduce el slug del deporte a su etiqueta visible', () => {
    expect(venueSportLabel(sampleData.futbol)).toBe('Fútbol');
    expect(venueSportLabel(sampleData.padel)).toBe('Pádel');
    expect(venueSportLabel(sampleData.calistenia)).toBe('calistenia');
    expect(venueSportLabel(null)).toBe('');
  });
});
