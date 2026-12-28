/** @vitest-environment jsdom */
import {
  sampleData,
  confirmation,
  makeConfirmation,
  mockEstablishmentId,
  mockEstablishmentId2,
  mockClearEstablishmentConfirmationIfKey,
  makeConfirmation2,
} from './mocks/establishmentConfirmation.mock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ONBOARDING_CONFIRMATION_KEY_PREFIX, clearEstablishmentConfirmationIfKey, readEstablishmentConfirmation, saveEstablishmentConfirmation } from '../../src/lib/establishmentConfirmation';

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

    expect(readEstablishmentConfirmation(sampleData.uConf)).toEqual(saved);
    expect(window.sessionStorage.getItem(confirmationKey(sampleData.uConf))).toContain(
      'est-1',
    );
    expect(window.sessionStorage.getItem(confirmationKey(sampleData.uConf))).not.toMatch(
      /transferKey|llave/i,
    );
    // El acuse es de una cuenta: otra no lo ve.
    expect(readEstablishmentConfirmation(sampleData.uOtra)).toBeNull();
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
      const saved = confirmation(makeConfirmation());
      saveEstablishmentConfirmation(saved);

      // La lectura sigue devolviendo la versión más nueva: sobrevive al
      // desmontaje de la página y a la cuota llena.
      expect(readEstablishmentConfirmation(sampleData.uMemoria)).toEqual(saved);
    } finally {
      restore();
    }
  });

  it('lee la versión en memoria sobre una anterior del almacén y no la resucita al limpiar', () => {
    const userId = 'u-cuota';
    const older = confirmation({
      userId,
      establishmentId: mockEstablishmentId,
      idempotencyKey: 'key-vieja',
      startedAt: sampleData.startedAt,
    });
    const newer = confirmation({
      userId,
      establishmentId: mockEstablishmentId2,
      idempotencyKey: 'key-nueva',
      name: sampleData.name,
      startedAt: sampleData.startedAt2,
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

      clearEstablishmentConfirmationIfKey(userId, sampleData.keyNueva);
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
      startedAt: sampleData.startedAt3,
    });
    saveEstablishmentConfirmation(current);

    clearEstablishmentConfirmationIfKey(userId, sampleData.keyAnterior);
    expect(readEstablishmentConfirmation(userId)).toEqual(current);

    clearEstablishmentConfirmationIfKey(userId, sampleData.keyActual);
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
      clearEstablishmentConfirmationIfKey(userId, mockClearEstablishmentConfirmationIfKey);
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
      const saved = confirmation(makeConfirmation2());
      saveEstablishmentConfirmation(saved);
      expect(readEstablishmentConfirmation(sampleData.uSinStorage)).toEqual(saved);

      clearEstablishmentConfirmationIfKey(sampleData.uSinStorage, mockClearEstablishmentConfirmationIfKey);
      expect(readEstablishmentConfirmation(sampleData.uSinStorage)).toBeNull();
    } finally {
      if (original) Object.defineProperty(window, 'sessionStorage', original);
    }
  });
});
