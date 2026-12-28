import { sampleData } from './mocks/guardMode.mock';
import { describe, expect, it } from 'vitest';
import { resolveAuthzGuardMode } from '../../src/auth/guardMode';

describe('resolveAuthzGuardMode', () => {
  it('una producción sin variable usa el mapa real de la API', () => {
    expect(resolveAuthzGuardMode(undefined, true)).toBe('strict');
  });

  it('en desarrollo sin variable mantiene el portal navegable', () => {
    expect(resolveAuthzGuardMode(undefined, false)).toBe('off');
  });

  it('la variable explícita solo puede reforzar el modo en producción', () => {
    expect(resolveAuthzGuardMode(sampleData.off, true)).toBe('strict');
    expect(resolveAuthzGuardMode(sampleData.strict, false)).toBe('strict');
    expect(resolveAuthzGuardMode(sampleData.off, false)).toBe('off');
  });

  it('una producción con la variable apagada sigue exigiendo el guard', () => {
    // `VITE_AUTHZ_GUARD` es una variable de build pública: apagarla no puede
    // desactivar la autorización en un despliegue real.
    expect(resolveAuthzGuardMode(sampleData.off, true)).toBe('strict');
    expect(resolveAuthzGuardMode(sampleData.emptyText, true)).toBe('strict');
    expect(resolveAuthzGuardMode(sampleData.zeroResolveAuthzGuardMode, true)).toBe('strict');
  });
});
