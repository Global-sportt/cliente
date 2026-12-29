import { sampleData, permissions } from './mocks/permissionScope.mock';
import { describe, expect, it } from 'vitest';
import { hasPermission } from '../../src/auth/permissionScope';

describe('hasPermission', () => {
  it('rechaza códigos ausentes', () => {
    expect(hasPermission(permissions, sampleData.missing, sampleData.any)).toBe(false);
  });

  it('tenant acepta establishment o platform', () => {
    expect(hasPermission(permissions, sampleData.venueRead, sampleData.tenant)).toBe(true);
    expect(hasPermission(permissions, sampleData.userRead, sampleData.tenant)).toBe(true);
    expect(hasPermission(permissions, sampleData.bookingCancel, sampleData.tenant)).toBe(false);
  });

  it('own solo own', () => {
    expect(hasPermission(permissions, sampleData.bookingCancel, sampleData.own)).toBe(true);
    expect(hasPermission(permissions, sampleData.venueRead, sampleData.own)).toBe(false);
  });

  it('any concede si el código existe', () => {
    expect(hasPermission(permissions, sampleData.bookingCancel, sampleData.any)).toBe(true);
  });
});