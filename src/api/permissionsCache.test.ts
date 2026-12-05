import { afterEach, describe, expect, it } from 'vitest';
import type { PermissionsSnapshot } from './permissions';
import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from './permissionsCache';

function snapshot(
  establishmentId: string | null,
  version: string,
): PermissionsSnapshot {
  return {
    establishmentId,
    version,
    role: 'owner',
    membershipStatus: 'active',
    isPlatformAdmin: false,
    permissions: { 'venue:read': 'establishment' },
  };
}

describe('permissionsCache', () => {
  afterEach(() => {
    clearPermissionsCache();
  });

  it('recuerda y lee por sede', () => {
    const saved = rememberPermissions(snapshot('e1', 'v1'));
    expect(readPermissionsCache('e1')).toBe(saved);
  });

  it('reemplaza versión anterior de la misma sede', () => {
    rememberPermissions(snapshot('e1', 'v1'));
    const v2 = rememberPermissions(snapshot('e1', 'v2'));
    expect(readPermissionsCache('e1')).toBe(v2);
  });

  it('clear vacía todo', () => {
    rememberPermissions(snapshot('e1', 'v1'));
    clearPermissionsCache();
    expect(readPermissionsCache('e1')).toBeUndefined();
  });
});