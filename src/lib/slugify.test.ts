import { describe, expect, it } from 'vitest';
import { slugifyEstablishmentName } from './slugify';

describe('slugifyEstablishmentName', () => {
  it('normaliza acentos y espacios', () => {
    expect(slugifyEstablishmentName('Cancha Norte')).toBe('cancha-norte');
    expect(slugifyEstablishmentName('Sede Bogotá')).toBe('sede-bogota');
  });

  it('recorta a 80 caracteres sin dejar guión final', () => {
    const long = 'a'.repeat(90);
    const slug = slugifyEstablishmentName(long);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('elimina guiones sobrantes tras recorte', () => {
    const slug = slugifyEstablishmentName(`${'mi-sede-'.repeat(12)}fin`);
    expect(slug.endsWith('-')).toBe(false);
  });
});