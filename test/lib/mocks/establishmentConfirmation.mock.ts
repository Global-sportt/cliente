import { type EstablishmentConfirmation } from '../../../src/lib/establishmentConfirmation';

export function confirmation(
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

export const makeConfirmation = () => ({ userId: 'u-memoria' });

export const mockEstablishmentId = 'est-vieja';

export const mockEstablishmentId2 = 'est-nueva';

export const mockClearEstablishmentConfirmationIfKey = 'key-1';

export const makeConfirmation2 = () => ({ userId: 'u-sin-storage' });

export const sampleData = {
  uConf: 'u-conf',
  uOtra: 'u-otra',
  uMemoria: 'u-memoria',
  startedAt: 1,
  name: 'Sede Nueva',
  startedAt2: 2,
  keyNueva: 'key-nueva',
  startedAt3: 5,
  keyAnterior: 'key-anterior',
  keyActual: 'key-actual',
  uSinStorage: 'u-sin-storage',
} as const;
