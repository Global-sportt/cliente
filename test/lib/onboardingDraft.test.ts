/** @vitest-environment jsdom */
import {
  sampleData,
  draft,
  mockClearEstablishmentDraft,
  mockClearEstablishmentDraft2,
  makeEstablishmentDraftInput,
  mockSetItem,
  makeNameAndTransferKey,
  makeExtra,
  makeDInput,
  makeNewer,
  mockAdoptEstablishmentDraft,
  makeOwn,
  makeTransfer,
  makeLater,
} from './mocks/onboardingDraft.mock';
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
} from '../../src/lib/onboardingDraft';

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
  clearEstablishmentDraft(mockClearEstablishmentDraft);
  clearEstablishmentDraft(mockClearEstablishmentDraft2);
  window.sessionStorage.clear();
});

describe('borrador del alta de sede', () => {
  it('devuelve null cuando no hay nada guardado', () => {
    expect(readEstablishmentDraft()).toBeNull();
  });

  it('guarda y recupera solo los datos de la sede', () => {
    const saved = saveEstablishmentDraft(makeEstablishmentDraftInput());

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
    window.sessionStorage.setItem(ONBOARDING_DRAFT_KEY, mockSetItem);
    expect(readEstablishmentDraft()).toBeNull();

    window.sessionStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify(makeNameAndTransferKey()),
    );
    expect(readEstablishmentDraft()).toBeNull();

    window.sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(makeExtra()));
    expect(readEstablishmentDraft()).toEqual(draft);
  });

  it('limpia el borrador al crear la sede', () => {
    saveEstablishmentDraft(draft);
    clearEstablishmentDraft();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(readEstablishmentDraft()).toBeNull();
  });

  it('mantiene la última edición de cada cuenta sin acceso a sessionStorage', () => {
    saveEstablishmentDraft(draft, mockClearEstablishmentDraft);
    stashAlternativeDraft(mockClearEstablishmentDraft, draft);
    const updated = makeDInput();
    const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage')!;
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get: () => { throw new Error('Almacenamiento bloqueado'); },
    });
    try {
      saveEstablishmentDraft({ ...updated, currency: sampleData.currency }, mockClearEstablishmentDraft);
      stashAlternativeDraft(mockClearEstablishmentDraft, updated);
      expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(updated);
      expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
      expect(readEstablishmentDraft()).toBeNull();
      clearEstablishmentDraftIfCurrent(draft, mockClearEstablishmentDraft);
      expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(updated);
    } finally {
      Object.defineProperty(window, 'sessionStorage', original);
    }
    expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(updated);
    expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toEqual(updated);
    clearEstablishmentDraftIfCurrent(updated, mockClearEstablishmentDraft);
    expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toBeNull();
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
    const other = makeDInput();

    it('mueve el traspaso a la clave de la cuenta y lo consume', () => {
      saveEstablishmentDraft(draft);

      expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
      expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
      expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
      expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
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
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
        // La clave anónima se consumió: B, en la misma pestaña, no lo ve.
        expect(data.has(ONBOARDING_DRAFT_KEY)).toBe(false);
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
        expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
        // A vuelve: lo recupera de memoria aunque el fallo de cuota persista.
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);

        // Y la copia se descarta cuando el dueño limpia su borrador.
        clearEstablishmentDraft(mockClearEstablishmentDraft);
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toBeNull();
      } finally {
        clearEstablishmentDraft(mockClearEstablishmentDraft);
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
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);

        // Una respuesta tarde del submit anterior no borra lo que se escribió
        // después (la copia en memoria ya tiene otra versión).
        const newer = makeNewer();
        saveEstablishmentDraft(newer, mockClearEstablishmentDraft);
        clearEstablishmentDraftIfCurrent(draft, mockClearEstablishmentDraft);
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(newer);

        // El submit confirmado sí descarta la copia de esa cuenta…
        clearEstablishmentDraftIfCurrent(newer, mockClearEstablishmentDraft);
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toBeNull();
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toBeNull();
        // …y B, en la misma pestaña, nunca la vio.
        expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
      } finally {
        clearEstablishmentDraft(mockClearEstablishmentDraft);
        if (original) Object.defineProperty(window, 'sessionStorage', original);
      }
    });

    it('no pisa el borrador que la cuenta ya tenía y descarta el traspaso', () => {
      saveEstablishmentDraft(other, mockClearEstablishmentDraft);
      saveEstablishmentDraft(draft);

      expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(other);
      expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(other);
      // El traspaso no queda a la vista de otra cuenta en la misma pestaña.
      expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    });

    it('devuelve el borrador propio cuando no hay traspaso', () => {
      saveEstablishmentDraft(other, mockClearEstablishmentDraft);
      expect(window.sessionStorage.getItem(ONBOARDING_OWNER_DRAFT_PREFIX + 'u-1')).not.toBeNull();

      expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(other);
      expect(adoptEstablishmentDraft(mockAdoptEstablishmentDraft)).toBeNull();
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
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
        // La clave anónima sigue físicamente ahí, pero queda marcada para A.
        expect(data.get(ONBOARDING_DRAFT_KEY)).toBe(JSON.stringify(draft));
        expect(data.get(ONBOARDING_DRAFT_CLAIM_KEY)).toBe('u-1');

        // B no la puede leer ni adoptar: tampoco por la lectura anónima.
        expect(readEstablishmentDraft()).toBeNull();
        expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();

        // A sí la conserva.
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
      } finally {
        clearEstablishmentDraft(mockClearEstablishmentDraft);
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
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
        // Ni siquiera se pudo escribir la marca duradera.
        expect(data.has(ONBOARDING_DRAFT_CLAIM_KEY)).toBe(false);

        expect(readEstablishmentDraft()).toBeNull();
        expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
        expect(adoptEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();

        // A lo recupera de la copia en memoria.
        expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(draft);
      } finally {
        clearEstablishmentDraft(mockClearEstablishmentDraft);
        clearEstablishmentDraft();
        restore();
      }
    });

    it('guarda el traspaso como respaldo alternativo si la cuenta ya tenía otro', () => {
      saveEstablishmentDraft(other, mockClearEstablishmentDraft);
      saveEstablishmentDraft(draft);

      expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(other);
      expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(other);
      // El anónimo no se pierde: queda en el respaldo alternativo de A.
      expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(draft);
      // Y ninguna otra cuenta lo ve ni lo puede consumir.
      expect(readAlternativeDraft(mockClearEstablishmentDraft2)).toBeNull();
      expect(consumeAlternativeDraft(mockClearEstablishmentDraft2)).toBeNull();
      expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
      expect(adoptEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();

      expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toEqual(draft);
      expect(readAlternativeDraft(mockClearEstablishmentDraft)).toBeNull();
    });

    it('conserva el borrador más nuevo si setItem falla con uno anterior guardado', () => {
      saveEstablishmentDraft(other, mockClearEstablishmentDraft2);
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
        const newer = makeNewer();
        expect(saveEstablishmentDraft(newer, mockClearEstablishmentDraft2)).toEqual(newer);
        // En el almacén quedó la versión anterior; la nueva vive en memoria.
        expect(JSON.parse(data.get(ownerKey) ?? '{}').name).toBe('Cancha Sur');
        expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toEqual(newer);

        // Una respuesta tarde del envío anterior no borra la versión nueva.
        clearEstablishmentDraftIfCurrent(other, mockClearEstablishmentDraft2);
        expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toEqual(newer);
      } finally {
        clearEstablishmentDraft(mockClearEstablishmentDraft2);
        restore();
      }
    });
  });
});

describe('respaldo alternativo del borrador', () => {
  const own = makeOwn();
  const transfer = makeTransfer();

  it('intercambia el borrador activo con el respaldo sin perder ninguno', () => {
    saveEstablishmentDraft(own, mockClearEstablishmentDraft);
    saveEstablishmentDraft(transfer);

    // El traspaso no pisa el borrador de la cuenta: queda como respaldo.
    expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(own);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(transfer);

    // Recuperar el respaldo deja el borrador que estaba activo en su lugar.
    const recovered = consumeAlternativeDraft(mockClearEstablishmentDraft);
    expect(recovered).toEqual(transfer);
    stashAlternativeDraft(mockClearEstablishmentDraft, own);
    saveEstablishmentDraft(transfer, mockClearEstablishmentDraft);

    expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(transfer);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(own);
    // Y se puede volver: nada del trabajo anterior se perdió.
    expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toEqual(own);
    expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(transfer);
  });

  it('conserva en memoria el respaldo si el almacén rechaza la escritura', () => {
    saveEstablishmentDraft(own, mockClearEstablishmentDraft);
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
      stashAlternativeDraft(mockClearEstablishmentDraft, transfer);
      expect(data.has(alternativeKey)).toBe(false);
      // La versión más reciente vive en memoria y solo la ve su dueño.
      expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(transfer);
      expect(readAlternativeDraft(mockClearEstablishmentDraft2)).toBeNull();
      expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toEqual(transfer);
      expect(readAlternativeDraft(mockClearEstablishmentDraft)).toBeNull();
    } finally {
      restore();
      clearEstablishmentDraft(mockClearEstablishmentDraft);
    }
  });

  it('conserva dos traspasos aunque la cuenta ya tuviera su propio borrador', () => {
    const later = makeLater();
    saveEstablishmentDraft(own, mockClearEstablishmentDraft);
    saveEstablishmentDraft(transfer);

    // El primer traspaso (T1) no pisa el borrador propio: queda de respaldo.
    expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(own);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(transfer);

    // Un traspaso nuevo (T2) llega después: no desplaza ni descarta a T1.
    saveEstablishmentDraft(later);
    expect(adoptEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(own);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(transfer);

    // Los dos siguen accesibles para la cuenta, en orden de llegada.
    expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toEqual(transfer);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toEqual(later);
    expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toEqual(later);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toBeNull();

    // Y ninguna otra cuenta de la pestaña los ve ni los consume.
    expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
    expect(readAlternativeDraft(mockClearEstablishmentDraft2)).toBeNull();
    expect(consumeAlternativeDraft(mockClearEstablishmentDraft2)).toBeNull();
    expect(readEstablishmentDraft(mockClearEstablishmentDraft2)).toBeNull();
  });

  it('descarta el respaldo y confirma que el almacén quedó limpio', () => {
    saveEstablishmentDraft(own, mockClearEstablishmentDraft);
    stashAlternativeDraft(mockClearEstablishmentDraft, transfer);

    expect(discardAlternativeDraft(mockClearEstablishmentDraft)).toBe(true);
    expect(readAlternativeDraft(mockClearEstablishmentDraft)).toBeNull();
    // El borrador activo no se toca.
    expect(readEstablishmentDraft(mockClearEstablishmentDraft)).toEqual(own);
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
      expect(discardAlternativeDraft(mockClearEstablishmentDraft)).toBe(false);
      // La clave sigue físicamente en el almacén…
      expect(data.has(alternativeKey)).toBe(true);
      // …pero la marca en memoria impide que vuelva a ofrecerse.
      expect(readAlternativeDraft(mockClearEstablishmentDraft)).toBeNull();
      expect(consumeAlternativeDraft(mockClearEstablishmentDraft)).toBeNull();
    } finally {
      clearEstablishmentDraft(mockClearEstablishmentDraft);
      restore();
    }
  });
});
