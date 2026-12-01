import { describe, expect, it } from 'vitest';
import { hasPermission } from './permissionScope';

describe('hasPermission', () => {
  const permissions = {
    'venue:read': 'establishment' as const,
    'booking:cancel': 'own' as const,
    'user:read': 'platform' as const,
  };

  it('rechaza códigos ausentes', () => {
    expect(hasPermission(permissions, 'missing', 'any')).toBe(false);
  });

  it('tenant acepta establishment o platform', () => {
    expect(hasPermission(permissions, 'venue:read', 'tenant')).toBe(true);
    expect(hasPermission(permissions, 'user:read', 'tenant')).toBe(true);
    expect(hasPermission(permissions, 'booking:cancel', 'tenant')).toBe(false);
  });

  it('own solo own', () => {
    expect(hasPermission(permissions, 'booking:cancel', 'own')).toBe(true);
    expect(hasPermission(permissions, 'venue:read', 'own')).toBe(false);
  });

  it('any concede si el código existe', () => {
    expect(hasPermission(permissions, 'booking:cancel', 'any')).toBe(true);
  });
});