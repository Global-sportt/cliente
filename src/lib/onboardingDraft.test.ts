/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearEstablishmentDraft,
  ONBOARDING_DRAFT_KEY,
  readEstablishmentDraft,
  saveEstablishmentDraft,
} from './onboardingDraft';

const draft = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  transferKey: 'llave-segura-2026',
};

afterEach(() => {
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('borrador del alta de sede', () => {
  it('devuelve null cuando no hay nada guardado', () => {
    expect(readEstablishmentDraft()).toBeNull();
  });

  it('guarda y recupera solo los datos de la sede', () => {
    const saved = saveEstablishmentDraft({
      ...draft,
      name: '  Cancha Norte  ',
      currency: 'cop',
    });

    expect(saved).toEqual(draft);
    expect(readEstablishmentDraft()).toEqual(draft);

    const raw = window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY) ?? '';
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual([
      'currency',
      'name',
      'slug',
      'timezone',
      'transferKey',
    ]);
    expect(raw).not.toMatch(/password|nationalId|camila/i);
  });

  it('descarta borradores corruptos o incompletos', () => {
    window.sessionStorage.setItem(ONBOARDING_DRAFT_KEY, '{no es json');
    expect(readEstablishmentDraft()).toBeNull();

    window.sessionStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ name: 'Sede sin slug', transferKey: 'x' }),
    );
    expect(readEstablishmentDraft()).toBeNull();

    window.sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify({ ...draft, extra: 'x' }));
    expect(readEstablishmentDraft()).toEqual(draft);
  });

  it('limpia el borrador al crear la sede', () => {
    saveEstablishmentDraft(draft);
    clearEstablishmentDraft();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(readEstablishmentDraft()).toBeNull();
  });

  it('sobrevive a un navegador que bloquea el almacenamiento', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });

    expect(readEstablishmentDraft()).toBeNull();
    expect(saveEstablishmentDraft(draft)).toEqual(draft);
    expect(() => clearEstablishmentDraft()).not.toThrow();
  });

  it('sigue funcionando cuando el navegador ni siquiera expone sessionStorage', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('bloqueado');
      },
    });

    try {
      expect(readEstablishmentDraft()).toBeNull();
      expect(saveEstablishmentDraft(draft)).toEqual(draft);
      expect(() => clearEstablishmentDraft()).not.toThrow();
    } finally {
      if (original) Object.defineProperty(window, 'sessionStorage', original);
    }
  });
});
