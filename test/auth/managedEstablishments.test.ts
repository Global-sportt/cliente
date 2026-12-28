import {
  sampleData,
  makeHasActiveVenueMembership,
  makeHasActiveVenueMembership2,
  makeManagedEstablishments,
  makePostLoginPath,
  makePostLoginPath2,
} from './mocks/managedEstablishments.mock';
import { describe, expect, it } from 'vitest';

import {
  CREATE_ESTABLISHMENT_PATH,
  hasActiveVenueMembership,
  isPublicReturnPath,
  managedEstablishments,
  needsEstablishmentOnboarding,
  postLoginPath,
  resolveLoginRedirect,
} from '../../src/auth/managedEstablishments';

describe('managedEstablishments', () => {
  it('detecta membresías activas y sedes gestionadas', () => {
    expect(hasActiveVenueMembership([])).toBe(false);
    expect(hasActiveVenueMembership(makeHasActiveVenueMembership())).toBe(true);
    expect(hasActiveVenueMembership(makeHasActiveVenueMembership2())).toBe(false);
    expect(managedEstablishments(makeManagedEstablishments())).toHaveLength(1);
  });

  it('onboarding solo sin membresías activas', () => {
    expect(needsEstablishmentOnboarding([])).toBe(true);
    expect(needsEstablishmentOnboarding(makeHasActiveVenueMembership())).toBe(false);
    expect(needsEstablishmentOnboarding(makeHasActiveVenueMembership2())).toBe(true);
  });

  it('post-login envía a crear sede, inicio o panel', () => {
    expect(postLoginPath([])).toBe(CREATE_ESTABLISHMENT_PATH);
    expect(postLoginPath(makeHasActiveVenueMembership())).toBe('/');
    expect(postLoginPath(makePostLoginPath())).toBe('/panel');
    expect(postLoginPath(makePostLoginPath2())).toBe('/panel');
  });

  it('reconoce solo rutas públicas de eventos como destino de retorno', () => {
    expect(isPublicReturnPath(sampleData.eventosPublicosRoute)).toBe(true);
    expect(isPublicReturnPath(sampleData.eventosPublicosEv1Route)).toBe(true);
    expect(isPublicReturnPath(sampleData.eVENTOSPUBLICOSEv1Route)).toBe(true);
    expect(isPublicReturnPath(sampleData.eventosPublicosEv1InscripcionRoute)).toBe(false);
    expect(isPublicReturnPath(sampleData.eventosRoute)).toBe(false);
    expect(isPublicReturnPath(sampleData.panelEventosRoute)).toBe(false);
    expect(isPublicReturnPath(sampleData.evilExampleEventosPublicosRoute)).toBe(false);
  });

  it('login con returnTo del alta vuelve al wizard aunque ya tenga sedes', () => {
    expect(resolveLoginRedirect(makePostLoginPath(), CREATE_ESTABLISHMENT_PATH)).toBe(
      CREATE_ESTABLISHMENT_PATH,
    );
    expect(
      resolveLoginRedirect(makeHasActiveVenueMembership(), `${CREATE_ESTABLISHMENT_PATH}?origen=cuenta`),
    ).toBe(CREATE_ESTABLISHMENT_PATH);
    expect(resolveLoginRedirect(makePostLoginPath(), sampleData.panelEstablecimientosRoute)).toBe(
      '/panel/establecimientos',
    );
    expect(resolveLoginRedirect(makeHasActiveVenueMembership(), sampleData.panelRoute)).toBe('/');
    expect(resolveLoginRedirect(makeHasActiveVenueMembership(), sampleData.panelCalendarioRoute)).toBe('/');
    expect(resolveLoginRedirect(makeHasActiveVenueMembership(), sampleData.pANELCalendarioRoute)).toBe('/');
    expect(resolveLoginRedirect([], null)).toBe(CREATE_ESTABLISHMENT_PATH);
  });
});
