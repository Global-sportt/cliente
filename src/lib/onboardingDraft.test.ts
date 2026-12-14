/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptEstablishmentDraft,
  clearEstablishmentDraft,
  clearEstablishmentDraftIfCurrent,
  consumeAlternativeDraft,
  discardAlternativeDraft,
  ONBOARDING_ALTERNATIVE_DRAFT_PREFIX,
  ONBOARDING_DRAFT_CLAIM_KEY,
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_OWNER_DRAFT_PREFIX,
  readAlternativeDraft,
  readEstablishmentDraft,
  saveEstablishmentDraft,
  stashAlternativeDraft,
} from './onboardingDraft';

const draft = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  transferKey: 'llave-segura-2026',
};

function installStorage(storage: {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}) {
  const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    value: storage,
  });
  return () => {
    if (original) Object.defineProperty(window, 'sessionStorage', original);
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  clearEstablishmentDraft();
  clearEstablishmentDraft('u-1');
  clearEstablishmentDraft('u-2');
  window.sessionStorage.clear();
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

  it('mantiene la última edición de cada cuenta sin acceso a sessionStorage', () => {
    saveEstablishmentDraft(draft, 'u-1');
    stashAlternativeDraft('u-1', draft);
    const updated = { ...draft, name: 'Cancha Sur', slug: 'cancha-sur' };
    const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage')!;
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get: () => { throw new Error('Almacenamiento bloqueado'); },
    });
    try {
      saveEstablishmentDraft({ ...updated, currency: 'cop' }, 'u-1');
      stashAlternativeDraft('u-1', updated);
      expect(readEstablishmentDraft('u-1')).toEqual(updated);
      expect(readEstablishmentDraft('u-2')).toBeNull();
      expect(readEstablishmentDraft()).toBeNull();
      clearEstablishmentDraftIfCurrent(draft, 'u-1');
      expect(adoptEstablishmentDraft('u-1')).toEqual(updated);
    } finally {
      Object.defineProperty(window, 'sessionStorage', original);
    }
    expect(readEstablishmentDraft('u-1')).toEqual(updated);
    expect(consumeAlternativeDraft('u-1')).toEqual(updated);
    clearEstablishmentDraftIfCurrent(updated, 'u-1');
    expect(readEstablishmentDraft('u-1')).toBeNull();
  });

  it('sobrevive a un navegador que bloquea el almacenamiento', () => {
    // `Storage.prototype` no intercepta este `sessionStorage` (vive en otro
    // realm), así que se sustituye el objeto completo: esto sí simula un
    // navegador que rechaza leer, escribir y borrar.
    const blocked = () => {
      throw new Error('bloqueado');
    };
    const restore = installStorage({
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });

    try {
      expect(readEstablishmentDraft()).toBeNull();
      expect(saveEstablishmentDraft(draft)).toEqual(draft);
      expect(() => clearEstablishmentDraft()).not.toThrow();
    } finally {
      restore();
    }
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

    it('no deja el traspaso a otra cuenta si removeItem falla tras copiarlo', () => {
      const data = new Map<string, string>([
        [ONBOARDING_DRAFT_KEY, JSON.stringify(draft)],
      ]);
      const restore = installStorage({
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => {
          data.set(key, value);
        },
        removeItem: () => {
          throw new Error('bloqueado');
        },
      });

      try {
        expect(adoptEstablishmentDraft('u-1')).toEqual(draft);
        // La clave anónima sigue físicamente ahí, pero queda marcada para A.
        expect(data.get(ONBOARDING_DRAFT_KEY)).toBe(JSON.stringify(draft));
        expect(data.get(ONBOARDING_DRAFT_CLAIM_KEY)).toBe('u-1');

        // B no la puede leer ni adoptar: tampoco por la lectura anónima.
        expect(readEstablishmentDraft()).toBeNull();
        expect(readEstablishmentDraft('u-2')).toBeNull();
        expect(adoptEstablishmentDraft('u-2')).toBeNull();

        // A sí la conserva.
        expect(readEstablishmentDraft('u-1')).toEqual(draft);
      } finally {
        clearEstablishmentDraft('u-1');
        clearEstablishmentDraft();
        restore();
      }
    });

    it('bloquea el traspaso a otra cuenta aunque setItem y removeItem fallen juntos', () => {
      const data = new Map<string, string>([
        [ONBOARDING_DRAFT_KEY, JSON.stringify(draft)],
      ]);
      const restore = installStorage({
        getItem: (key) => data.get(key) ?? null,
        setItem: () => {
          throw new Error('sin espacio');
        },
        removeItem: () => {
          throw new Error('bloqueado');
        },
      });

      try {
        expect(adoptEstablishmentDraft('u-1')).toEqual(draft);
        // Ni siquiera se pudo escribir la marca duradera.
        expect(data.has(ONBOARDING_DRAFT_CLAIM_KEY)).toBe(false);

        expect(readEstablishmentDraft()).toBeNull();
        expect(readEstablishmentDraft('u-2')).toBeNull();
        expect(adoptEstablishmentDraft('u-2')).toBeNull();

        // A lo recupera de la copia en memoria.
        expect(readEstablishmentDraft('u-1')).toEqual(draft);
      } finally {
        clearEstablishmentDraft('u-1');
        clearEstablishmentDraft();
        restore();
      }
    });

    it('guarda el traspaso como respaldo alternativo si la cuenta ya tenía otro', () => {
      saveEstablishmentDraft(other, 'u-1');
      saveEstablishmentDraft(draft);

      expect(adoptEstablishmentDraft('u-1')).toEqual(other);
      expect(readEstablishmentDraft('u-1')).toEqual(other);
      // El anónimo no se pierde: queda en el respaldo alternativo de A.
      expect(readAlternativeDraft('u-1')).toEqual(draft);
      // Y ninguna otra cuenta lo ve ni lo puede consumir.
      expect(readAlternativeDraft('u-2')).toBeNull();
      expect(consumeAlternativeDraft('u-2')).toBeNull();
      expect(readEstablishmentDraft('u-2')).toBeNull();
      expect(adoptEstablishmentDraft('u-2')).toBeNull();

      expect(consumeAlternativeDraft('u-1')).toEqual(draft);
      expect(readAlternativeDraft('u-1')).toBeNull();
    });

    it('conserva el borrador más nuevo si setItem falla con uno anterior guardado', () => {
      saveEstablishmentDraft(other, 'u-2');
      const ownerKey = `${ONBOARDING_OWNER_DRAFT_PREFIX}u-2`;
      const stored = window.sessionStorage.getItem(ownerKey) ?? '';
      const data = new Map<string, string>([[ownerKey, stored]]);
      const restore = installStorage({
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => {
          if (key === ownerKey) throw new Error('sin espacio');
          data.set(key, value);
        },
        removeItem: (key) => {
          data.delete(key);
        },
      });

      try {
        const newer = { ...draft, name: 'Cancha Nueva', slug: 'cancha-nueva' };
        expect(saveEstablishmentDraft(newer, 'u-2')).toEqual(newer);
        // En el almacén quedó la versión anterior; la nueva vive en memoria.
        expect(JSON.parse(data.get(ownerKey) ?? '{}').name).toBe('Cancha Sur');
        expect(readEstablishmentDraft('u-2')).toEqual(newer);

        // Una respuesta tarde del envío anterior no borra la versión nueva.
        clearEstablishmentDraftIfCurrent(other, 'u-2');
        expect(readEstablishmentDraft('u-2')).toEqual(newer);
      } finally {
        clearEstablishmentDraft('u-2');
        restore();
      }
    });
  });
});

describe('respaldo alternativo del borrador', () => {
  const own = { ...draft, name: 'Cancha Propia', slug: 'cancha-propia' };
  const transfer = { ...draft, name: 'Cancha Traspaso', slug: 'cancha-traspaso' };

  it('intercambia el borrador activo con el respaldo sin perder ninguno', () => {
    saveEstablishmentDraft(own, 'u-1');
    saveEstablishmentDraft(transfer);

    // El traspaso no pisa el borrador de la cuenta: queda como respaldo.
    expect(adoptEstablishmentDraft('u-1')).toEqual(own);
    expect(readAlternativeDraft('u-1')).toEqual(transfer);

    // Recuperar el respaldo deja el borrador que estaba activo en su lugar.
    const recovered = consumeAlternativeDraft('u-1');
    expect(recovered).toEqual(transfer);
    stashAlternativeDraft('u-1', own);
    saveEstablishmentDraft(transfer, 'u-1');

    expect(readEstablishmentDraft('u-1')).toEqual(transfer);
    expect(readAlternativeDraft('u-1')).toEqual(own);
    // Y se puede volver: nada del trabajo anterior se perdió.
    expect(consumeAlternativeDraft('u-1')).toEqual(own);
    expect(readEstablishmentDraft('u-1')).toEqual(transfer);
  });

  it('conserva en memoria el respaldo si el almacén rechaza la escritura', () => {
    saveEstablishmentDraft(own, 'u-1');
    const alternativeKey = `${ONBOARDING_ALTERNATIVE_DRAFT_PREFIX}u-1`;
    const data = new Map<string, string>();
    const restore = installStorage({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        if (key === alternativeKey) throw new Error('sin espacio');
        data.set(key, value);
      },
      removeItem: (key) => {
        data.delete(key);
      },
    });

    try {
      stashAlternativeDraft('u-1', transfer);
      expect(data.has(alternativeKey)).toBe(false);
      // La versión más reciente vive en memoria y solo la ve su dueño.
      expect(readAlternativeDraft('u-1')).toEqual(transfer);
      expect(readAlternativeDraft('u-2')).toBeNull();
      expect(consumeAlternativeDraft('u-1')).toEqual(transfer);
      expect(readAlternativeDraft('u-1')).toBeNull();
    } finally {
      restore();
      clearEstablishmentDraft('u-1');
    }
  });

  it('conserva dos traspasos aunque la cuenta ya tuviera su propio borrador', () => {
    const later = { ...draft, name: 'Cancha Este', slug: 'cancha-este' };
    saveEstablishmentDraft(own, 'u-1');
    saveEstablishmentDraft(transfer);

    // El primer traspaso (T1) no pisa el borrador propio: queda de respaldo.
    expect(adoptEstablishmentDraft('u-1')).toEqual(own);
    expect(readAlternativeDraft('u-1')).toEqual(transfer);

    // Un traspaso nuevo (T2) llega después: no desplaza ni descarta a T1.
    saveEstablishmentDraft(later);
    expect(adoptEstablishmentDraft('u-1')).toEqual(own);
    expect(readAlternativeDraft('u-1')).toEqual(transfer);

    // Los dos siguen accesibles para la cuenta, en orden de llegada.
    expect(consumeAlternativeDraft('u-1')).toEqual(transfer);
    expect(readAlternativeDraft('u-1')).toEqual(later);
    expect(consumeAlternativeDraft('u-1')).toEqual(later);
    expect(readAlternativeDraft('u-1')).toBeNull();

    // Y ninguna otra cuenta de la pestaña los ve ni los consume.
    expect(readEstablishmentDraft('u-2')).toBeNull();
    expect(readAlternativeDraft('u-2')).toBeNull();
    expect(consumeAlternativeDraft('u-2')).toBeNull();
    expect(readEstablishmentDraft('u-2')).toBeNull();
  });

  it('descarta el respaldo y confirma que el almacén quedó limpio', () => {
    saveEstablishmentDraft(own, 'u-1');
    stashAlternativeDraft('u-1', transfer);

    expect(discardAlternativeDraft('u-1')).toBe(true);
    expect(readAlternativeDraft('u-1')).toBeNull();
    // El borrador activo no se toca.
    expect(readEstablishmentDraft('u-1')).toEqual(own);
  });

  it('no da por descartado un respaldo que el almacén no dejó borrar', () => {
    const alternativeKey = `${ONBOARDING_ALTERNATIVE_DRAFT_PREFIX}u-1`;
    const data = new Map<string, string>([
      [alternativeKey, JSON.stringify([transfer])],
    ]);
    const restore = installStorage({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    });

    try {
      expect(discardAlternativeDraft('u-1')).toBe(false);
      // La clave sigue físicamente en el almacén…
      expect(data.has(alternativeKey)).toBe(true);
      // …pero la marca en memoria impide que vuelva a ofrecerse.
      expect(readAlternativeDraft('u-1')).toBeNull();
      expect(consumeAlternativeDraft('u-1')).toBeNull();
    } finally {
      clearEstablishmentDraft('u-1');
      restore();
    }
  });
});
