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
} from './geo';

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
      venueBranding({
        primaryColor: '#f00',
        secondaryColor: 'rojo',
        logoUrl: 'https://cdn.example/logo.png',
        bannerUrl: 'javascript:alert(1)',
      }),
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
    expect(safeImageUrl('https://cdn.example/a.jpg')).toBe(
      'https://cdn.example/a.jpg',
    );
    expect(safeImageUrl('/assets/a.jpg')).toBe('/assets/a.jpg');
    expect(safeImageUrl('//evil.example/a.jpg')).toBeNull();
    expect(safeImageUrl('data:image/png;base64,xx')).toBeNull();
    expect(safeImageUrl('javascript:alert(1)')).toBeNull();
    expect(safeImageUrl(null)).toBeNull();
  });
});

describe('venueDistanceLabel', () => {
  it('formatea los kilómetros enviados por el servicio', () => {
    expect(venueDistanceLabel(0.35)).toBe('350 m');
    expect(venueDistanceLabel(3.24)).toBe('3,2 km');
    expect(venueDistanceLabel(12)).toBe('12 km');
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
      formatOperatingHours([
        { dayOfWeek: 1, opensAtMinutes: 360, closesAtMinutes: 720 },
        { dayOfWeek: 1, opensAtMinutes: 840, closesAtMinutes: 1320 },
        { dayOfWeek: 0, opensAtMinutes: 480, closesAtMinutes: 600 },
        { dayOfWeek: 9, opensAtMinutes: 0, closesAtMinutes: 60 },
      ]),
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
    expect(venuePath('sede norte')).toBe('/sedes/sede%20norte');
    expect(cityPath('bogota')).toBe('/sedes/ciudad/bogota');
    expect(sportPath('futbol')).toBe('/sedes/deporte/futbol');
  });

  it('normaliza y humaniza slugs', () => {
    expect(normalizeSlug(' Bogot%C3%A1 ')).toBe('bogotá');
    expect(normalizeSlug('mal%2')).toBe('mal%2');
    expect(humanizeSlug('san-jose_del-golf')).toBe('San Jose Del Golf');
  });

  it('usa el nombre del filtro o el slug como respaldo', () => {
    expect(
      filterLabel([{ slug: 'futbol', name: 'Fútbol' }], 'futbol'),
    ).toBe('Fútbol');
    expect(filterLabel([], 'micro-futbol')).toBe('Micro Futbol');
  });
});

describe('parsePageParam', () => {
  it('solo acepta enteros positivos', () => {
    expect(parsePageParam('3')).toBe(3);
    expect(parsePageParam('3.9')).toBe(3);
    expect(parsePageParam('0')).toBe(1);
    expect(parsePageParam('-2')).toBe(1);
    expect(parsePageParam('x')).toBe(1);
    expect(parsePageParam(null)).toBe(1);
  });
});

describe('venueSports', () => {
  it('limpia, deduplica y conserva el orden', () => {
    expect(venueSports([' futbol ', 'tenis', 'futbol', ''])).toEqual([
      'futbol',
      'tenis',
    ]);
    expect(venueSports(null)).toEqual([]);
  });

  it('traduce el slug del deporte a su etiqueta visible', () => {
    expect(venueSportLabel('futbol')).toBe('Fútbol');
    expect(venueSportLabel('padel')).toBe('Pádel');
    expect(venueSportLabel('calistenia')).toBe('calistenia');
    expect(venueSportLabel(null)).toBe('');
  });
});
