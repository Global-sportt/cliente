/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptEstablishmentDraft,
  clearEstablishmentDraft,
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_OWNER_DRAFT_PREFIX,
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

  describe('adoptar el borrador anónimo con la cuenta', () => {
    const other = { ...draft, name: 'Cancha Sur', slug: 'cancha-sur' };

    it('mueve el traspaso a la clave de la cuenta y lo consume', () => {
      saveEstablishmentDraft(draft);

      expect(adoptEstablishmentDraft('u-1')).toEqual(draft);
      expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
      expect(readEstablishmentDraft('u-1')).toEqual(draft);
      expect(readEstablishmentDraft('u-2')).toBeNull();
    });

    it('conserva el traspaso si la copia de la cuenta no se pudo guardar', () => {
      // El navegador rechaza escribir en la clave de la cuenta (cuota llena o
      // política), pero el traspaso anónimo sigue guardado.
      const data = new Map<string, string>([[ONBOARDING_DRAFT_KEY, JSON.stringify(draft)]]);
      const ownKey = `${ONBOARDING_OWNER_DRAFT_PREFIX}u-1`;
      const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (key === ownKey) throw new Error('sin espacio');
          data.set(key, value);
        },
        removeItem: (key: string) => {
          data.delete(key);
        },
      };
      const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
      Object.defineProperty(window, 'sessionStorage', {
        configurable: true,
        value: storage,
      });

      try {
        // El formulario sigue mostrando los datos aunque no se hayan persistido.
        expect(adoptEstablishmentDraft('u-1')).toEqual(draft);
        // Y el borrador no se da por consumido: sigue en la clave anónima.
        expect(data.get(ONBOARDING_DRAFT_KEY)).toBe(JSON.stringify(draft));
        expect(data.has(ownKey)).toBe(false);
      } finally {
        if (original) Object.defineProperty(window, 'sessionStorage', original);
      }
    });

    it('no pisa el borrador que la cuenta ya tenía y descarta el traspaso', () => {
      saveEstablishmentDraft(other, 'u-1');
      saveEstablishmentDraft(draft);

      expect(adoptEstablishmentDraft('u-1')).toEqual(other);
      expect(readEstablishmentDraft('u-1')).toEqual(other);
      // El traspaso no queda a la vista de otra cuenta en la misma pestaña.
      expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    });

    it('devuelve el borrador propio cuando no hay traspaso', () => {
      saveEstablishmentDraft(other, 'u-1');
      expect(window.sessionStorage.getItem(ONBOARDING_OWNER_DRAFT_PREFIX + 'u-1')).not.toBeNull();

      expect(adoptEstablishmentDraft('u-1')).toEqual(other);
      expect(adoptEstablishmentDraft('u-9')).toBeNull();
    });
  });
});
