import { sportNames } from './mocks/spaceCovers.mock';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPORT_COVER,
  SPORT_COVER_PATHS,
  sportCoverPath,
} from '../../src/lib/spaceCovers';

describe('spaceCovers', () => {
  it('publica una ruta propia por cada deporte del catálogo', () => {
    for (const [sport, path] of Object.entries(SPORT_COVER_PATHS)) {
      expect(path).toBe(`/static/space-covers/${sport}.jpg`);
    }
  });

  it('resuelve el deporte sin acentos y cae a la portada por defecto', () => {
    expect(sportCoverPath(sportNames.football)).toBe(SPORT_COVER_PATHS.futbol);
    expect(sportCoverPath(sportNames.padel)).toBe(SPORT_COVER_PATHS.padel);
    expect(sportCoverPath(sportNames.basketball)).toBe(SPORT_COVER_PATHS.baloncesto);
    expect(sportCoverPath(sportNames.futsal)).toBe(SPORT_COVER_PATHS.futsal);
    expect(sportCoverPath(sportNames.unknown)).toBe(DEFAULT_SPORT_COVER);
    expect(sportCoverPath(null)).toBe(DEFAULT_SPORT_COVER);
  });
});
