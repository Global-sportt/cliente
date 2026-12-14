/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ONBOARDING_CONFIRMATION_KEY_PREFIX,
  clearEstablishmentConfirmationIfKey,
  readEstablishmentConfirmation,
  saveEstablishmentConfirmation,
  type EstablishmentConfirmation,
} from './establishmentConfirmation';

function confirmation(
  overrides: Partial<EstablishmentConfirmation> = {},
): EstablishmentConfirmation {
  return {
    userId: 'u-conf',
    establishmentId: 'est-1',
    idempotencyKey: 'key-1',
    name: 'Cancha Norte',
    startedAt: 1,
    ...overrides,
  };
}

function confirmationKey(userId: string) {
  return `${ONBOARDING_CONFIRMATION_KEY_PREFIX}.${userId}`;
}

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
  window.sessionStorage.clear();
});

describe('acuse del alta de sede', () => {
  it('guarda y recupera el acuse de la cuenta sin la llave de transferencias', () => {
    const saved = confirmation();
    saveEstablishmentConfirmation(saved);

    expect(readEstablishmentConfirmation('u-conf')).toEqual(saved);
    expect(window.sessionStorage.getItem(confirmationKey('u-conf'))).toContain(
      'est-1',
    );
    expect(window.sessionStorage.getItem(confirmationKey('u-conf'))).not.toMatch(
      /transferKey|llave/i,
    );
    // El acuse es de una cuenta: otra no lo ve.
    expect(readEstablishmentConfirmation('u-otra')).toBeNull();
  });

  it('conserva el acuse en memoria cuando el navegador rechaza persistirlo', () => {
    const restore = installStorage({
      getItem: () => null,
      setItem: () => {
        throw new Error('sin espacio');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    });

    try {
      const saved = confirmation({ userId: 'u-memoria' });
      saveEstablishmentConfirmation(saved);

      // La lectura sigue devolviendo la versión más nueva: sobrevive al
      // desmontaje de la página y a la cuota llena.
      expect(readEstablishmentConfirmation('u-memoria')).toEqual(saved);
    } finally {
      restore();
    }
  });

  it('lee la versión en memoria sobre una anterior del almacén y no la resucita al limpiar', () => {
    const userId = 'u-cuota';
    const older = confirmation({
      userId,
      establishmentId: 'est-vieja',
      idempotencyKey: 'key-vieja',
      startedAt: 1,
    });
    const newer = confirmation({
      userId,
      establishmentId: 'est-nueva',
      idempotencyKey: 'key-nueva',
      name: 'Sede Nueva',
      startedAt: 2,
    });
    const data = new Map<string, string>([
      [confirmationKey(userId), JSON.stringify(older)],
    ]);
    // La cuota está llena: la escritura nueva falla y en el almacén queda la
    // versión anterior.
    const restore = installStorage({
      getItem: (key) => data.get(key) ?? null,
      setItem: () => {
        throw new Error('sin espacio');
      },
      removeItem: (key) => {
        data.delete(key);
      },
    });

    try {
      saveEstablishmentConfirmation(newer);
      expect(readEstablishmentConfirmation(userId)).toEqual(newer);

      clearEstablishmentConfirmationIfKey(userId, 'key-nueva');
      // Limpiar el acuse adoptado no resucita el de la versión anterior.
      expect(readEstablishmentConfirmation(userId)).toBeNull();
    } finally {
      restore();
    }
  });

  it('no borra un acuse que no es el que se adoptó', () => {
    const userId = 'u-vigente';
    const current = confirmation({
      userId,
      idempotencyKey: 'key-actual',
      startedAt: 5,
    });
    saveEstablishmentConfirmation(current);

    clearEstablishmentConfirmationIfKey(userId, 'key-anterior');
    expect(readEstablishmentConfirmation(userId)).toEqual(current);

    clearEstablishmentConfirmationIfKey(userId, 'key-actual');
    expect(readEstablishmentConfirmation(userId)).toBeNull();
  });

  it('oculta el acuse aunque removeItem falle, para que no reaparezca', () => {
    const userId = 'u-removal';
    const saved = confirmation({ userId });
    const data = new Map<string, string>([
      [confirmationKey(userId), JSON.stringify(saved)],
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
      expect(readEstablishmentConfirmation(userId)).toEqual(saved);
      clearEstablishmentConfirmationIfKey(userId, 'key-1');
      // La clave sigue físicamente ahí, pero ya no se ofrece como acuse.
      expect(data.has(confirmationKey(userId))).toBe(true);
      expect(readEstablishmentConfirmation(userId)).toBeNull();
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
      const saved = confirmation({ userId: 'u-sin-storage' });
      saveEstablishmentConfirmation(saved);
      expect(readEstablishmentConfirmation('u-sin-storage')).toEqual(saved);

      clearEstablishmentConfirmationIfKey('u-sin-storage', 'key-1');
      expect(readEstablishmentConfirmation('u-sin-storage')).toBeNull();
    } finally {
      if (original) Object.defineProperty(window, 'sessionStorage', original);
    }
  });
});
