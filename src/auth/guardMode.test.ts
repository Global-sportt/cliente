import { describe, expect, it } from 'vitest';
import { resolveAuthzGuardMode } from './guardMode';

describe('resolveAuthzGuardMode', () => {
  it('una producción sin variable usa el mapa real de la API', () => {
    expect(resolveAuthzGuardMode(undefined, true)).toBe('strict');
  });

  it('en desarrollo sin variable mantiene el portal navegable', () => {
    expect(resolveAuthzGuardMode(undefined, false)).toBe('off');
  });

  it('la variable explícita gana en ambos entornos', () => {
    expect(resolveAuthzGuardMode('off', true)).toBe('off');
    expect(resolveAuthzGuardMode('strict', false)).toBe('strict');
  });
});
