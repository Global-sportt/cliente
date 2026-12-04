import { beforeEach, describe, expect, it } from 'vitest';
import type { EstablishmentCustomer } from '../api/venue';
import {
  formatNationalIdDisplay,
  normalizeNationalId,
  registerPlayerNationalId,
  resetPlayerIdentityCache,
  resolvePlayerIdByNationalId,
} from './playerIdentity';

describe('playerIdentity', () => {
  beforeEach(() => {
    resetPlayerIdentityCache();
  });

  const customers: EstablishmentCustomer[] = [
    {
      id: 'player-real',
      displayName: 'Ana',
      email: 'a@test.com',
      phone: null,
      nationalId: '1234567890',
      bookingsCount: 1,
      lastBookingAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('normaliza documento y resuelve cliente por cédula', () => {
    expect(normalizeNationalId('1.234.567')).toBe('1234567');
    registerPlayerNationalId('cached-id', '999888777');
    expect(resolvePlayerIdByNationalId('999888777', customers)).toBe('cached-id');
    expect(resolvePlayerIdByNationalId('1234567890', customers)).toBe('player-real');
  });

  it('formatea cédula para mostrar', () => {
    registerPlayerNationalId('cached-id', '1234567890');
    expect(formatNationalIdDisplay('cached-id')).toBe('1.234.567.890');
  });

  it('prioriza el cliente de la sede activa sobre una caché de otra sede', () => {
    registerPlayerNationalId('player-otra-sede', '1234567890');
    expect(resolvePlayerIdByNationalId('1234567890', customers)).toBe('player-real');
  });
});