import { sampleData, makeCustomers, mockNormalizeNationalId } from './mocks/playerIdentity.mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EstablishmentCustomer } from '../../src/api/venue';
import {
  formatNationalIdDisplay,
  normalizeNationalId,
  registerPlayerNationalId,
  resetPlayerIdentityCache,
  resolvePlayerIdByNationalId,
} from '../../src/dashboard/playerIdentity';

describe('playerIdentity', () => {
  beforeEach(() => {
    resetPlayerIdentityCache();
  });

  const customers: EstablishmentCustomer[] = makeCustomers();

  it('normaliza documento y resuelve cliente por cédula', () => {
    expect(normalizeNationalId(mockNormalizeNationalId)).toBe('1234567');
    registerPlayerNationalId(sampleData.cachedId, sampleData.registerPlayerNationalIdInput);
    expect(resolvePlayerIdByNationalId(sampleData.registerPlayerNationalIdInput, customers)).toBe('cached-id');
    expect(resolvePlayerIdByNationalId(sampleData.resolvePlayerIdByNationalIdInput, customers)).toBe('player-real');
  });

  it('formatea cédula para mostrar', () => {
    registerPlayerNationalId(sampleData.cachedId, sampleData.resolvePlayerIdByNationalIdInput);
    expect(formatNationalIdDisplay(sampleData.cachedId)).toBe('1.234.567.890');
  });

  it('prioriza el cliente de la sede activa sobre una caché de otra sede', () => {
    registerPlayerNationalId(sampleData.playerOtraSede, sampleData.resolvePlayerIdByNationalIdInput);
    expect(resolvePlayerIdByNationalId(sampleData.resolvePlayerIdByNationalIdInput, customers)).toBe('player-real');
  });
});