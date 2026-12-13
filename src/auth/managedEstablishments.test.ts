import { describe, expect, it } from 'vitest';
import type { MyEstablishment } from '../api/establishments';
import {
  CREATE_ESTABLISHMENT_PATH,
  hasActiveVenueMembership,
  managedEstablishments,
  needsEstablishmentOnboarding,
  postLoginPath,
  resolveLoginRedirect,
} from './managedEstablishments';

const venue = (groups: string[], status: MyEstablishment['status'] = 'active'): MyEstablishment => ({
  id: 'e1',
  name: 'Sede',
  slug: 'sede',
  status,
  groups,
});

describe('managedEstablishments', () => {
  it('detecta membresías activas y sedes gestionadas', () => {
    expect(hasActiveVenueMembership([])).toBe(false);
    expect(hasActiveVenueMembership([venue(['player'])])).toBe(true);
    expect(hasActiveVenueMembership([venue(['owner'], 'suspended')])).toBe(false);
    expect(managedEstablishments([venue(['player']), venue(['owner'])])).toHaveLength(1);
  });

  it('onboarding solo sin membresías activas', () => {
    expect(needsEstablishmentOnboarding([])).toBe(true);
    expect(needsEstablishmentOnboarding([venue(['player'])])).toBe(false);
    expect(needsEstablishmentOnboarding([venue(['owner'], 'suspended')])).toBe(true);
  });

  it('post-login envía a crear sede, inicio o panel', () => {
    expect(postLoginPath([])).toBe(CREATE_ESTABLISHMENT_PATH);
    expect(postLoginPath([venue(['player'])])).toBe('/');
    expect(postLoginPath([venue(['owner'])])).toBe('/panel');
    expect(postLoginPath([venue(['staff'])])).toBe('/panel');
  });

  it('login con returnTo del alta vuelve al wizard aunque ya tenga sedes', () => {
    expect(resolveLoginRedirect([venue(['owner'])], CREATE_ESTABLISHMENT_PATH)).toBe(
      CREATE_ESTABLISHMENT_PATH,
    );
    expect(
      resolveLoginRedirect([venue(['player'])], `${CREATE_ESTABLISHMENT_PATH}?origen=cuenta`),
    ).toBe(CREATE_ESTABLISHMENT_PATH);
    expect(resolveLoginRedirect([venue(['owner'])], '/panel/establecimientos')).toBe(
      '/panel/establecimientos',
    );
    expect(resolveLoginRedirect([venue(['player'])], '/panel')).toBe('/');
    expect(resolveLoginRedirect([venue(['player'])], '/panel/calendario')).toBe('/');
    expect(resolveLoginRedirect([venue(['player'])], '/PANEL/calendario')).toBe('/');
    expect(resolveLoginRedirect([], null)).toBe(CREATE_ESTABLISHMENT_PATH);
  });
});
