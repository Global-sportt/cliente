import { sampleData, makeLongInput, makeLongInput2 } from './mocks/slugify.mock';
import { describe, expect, it } from 'vitest';
import { slugifyEstablishmentName } from '../../src/lib/slugify';

describe('slugifyEstablishmentName', () => {
  it('normaliza acentos y espacios', () => {
    expect(slugifyEstablishmentName(sampleData.canchaNorte)).toBe('cancha-norte');
    expect(slugifyEstablishmentName(sampleData.sedeBogota)).toBe('sede-bogota');
  });

  it('recorta a 80 caracteres sin dejar guión final', () => {
    const long = makeLongInput();
    const slug = slugifyEstablishmentName(long);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('elimina guiones sobrantes tras recorte', () => {
    const slug = slugifyEstablishmentName(`${makeLongInput2()}fin`);
    expect(slug.endsWith('-')).toBe(false);
  });
});