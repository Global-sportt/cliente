import { describe, expect, it } from 'vitest';
import type { MyEstablishment } from '../api/establishments';
import {
  CREATE_ESTABLISHMENT_PATH,
  postLoginPath,
  resolveLoginRedirect,
} from './managedEstablishments';

const venue = (groups: string[]): MyEstablishment => ({
  id: 'e1',
  name: 'Sede',
  slug: 'sede',
  status: 'active',
  groups,
});

describe('managedEstablishments', () => {
  it('envía a onboarding sin sedes gestionadas', () => {
    expect(postLoginPath([])).toBe(CREATE_ESTABLISHMENT_PATH);
    expect(postLoginPath([venue(['player'])])).toBe(CREATE_ESTABLISHMENT_PATH);
  });

  it('envía al panel si ya hay sede como owner o staff', () => {
    expect(postLoginPath([venue(['owner'])])).toBe('/panel');
    expect(postLoginPath([venue(['staff'])])).toBe('/panel');
  });

  it('login con sedes ignora volver al onboarding', () => {
    expect(resolveLoginRedirect([venue(['owner'])], CREATE_ESTABLISHMENT_PATH)).toBe(
      '/panel',
    );
    expect(resolveLoginRedirect([venue(['owner'])], '/panel/establecimientos')).toBe(
      '/panel/establecimientos',
    );
  });
});