/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptEstablishmentDraft,
  clearEstablishmentDraft,
  clearEstablishmentDraftIfCurrent,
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

    it('con la cuota llena no expone el traspaso a otra cuenta y el dueño lo recupera', () => {
      // El navegador rechaza escribir la clave de la cuenta (cuota llena).
      const data = new Map<string, string>([
        [ONBOARDING_DRAFT_KEY, JSON.stringify(draft)],
      ]);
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
        // A adopta el traspaso aunque la copia por cuenta no se guarde.
        expect(adoptEstablishmentDraft('u-1')).toEqual(draft);
        // La clave anónima se consumió: B, en la misma pestaña, no lo ve.
        expect(data.has(ONBOARDING_DRAFT_KEY)).toBe(false);
        expect(adoptEstablishmentDraft('u-2')).toBeNull();
        expect(readEstablishmentDraft('u-2')).toBeNull();
        // A vuelve: lo recupera de memoria aunque el fallo de cuota persista.
        expect(readEstablishmentDraft('u-1')).toEqual(draft);
        expect(adoptEstablishmentDraft('u-1')).toEqual(draft);

        // Y la copia se descarta cuando el dueño limpia su borrador.
        clearEstablishmentDraft('u-1');
        expect(readEstablishmentDraft('u-1')).toBeNull();
      } finally {
        clearEstablishmentDraft('u-1');
        if (original) Object.defineProperty(window, 'sessionStorage', original);
      }
    });

    it('limpia la copia en memoria al confirmar el alta y no la hereda otra cuenta', () => {
      // Misma cuota llena: la copia por cuenta solo vive en memoria.
      const data = new Map<string, string>([
        [ONBOARDING_DRAFT_KEY, JSON.stringify(draft)],
      ]);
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
        expect(adoptEstablishmentDraft('u-1')).toEqual(draft);
        expect(readEstablishmentDraft('u-1')).toEqual(draft);

        // Una respuesta tarde del submit anterior no borra lo que se escribió
        // después (la copia en memoria ya tiene otra versión).
        const newer = { ...draft, name: 'Cancha Nueva', slug: 'cancha-nueva' };
        saveEstablishmentDraft(newer, 'u-1');
        clearEstablishmentDraftIfCurrent(draft, 'u-1');
        expect(readEstablishmentDraft('u-1')).toEqual(newer);

        // El submit confirmado sí descarta la copia de esa cuenta…
        clearEstablishmentDraftIfCurrent(newer, 'u-1');
        expect(readEstablishmentDraft('u-1')).toBeNull();
        expect(adoptEstablishmentDraft('u-1')).toBeNull();
        // …y B, en la misma pestaña, nunca la vio.
        expect(readEstablishmentDraft('u-2')).toBeNull();
        expect(adoptEstablishmentDraft('u-2')).toBeNull();
      } finally {
        clearEstablishmentDraft('u-1');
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
