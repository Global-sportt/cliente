import { sampleData, snapshot } from './mocks/permissionsCache.mock';
import { afterEach, describe, expect, it } from 'vitest';

import {
  clearPermissionsCache,
  readPermissionsCache,
  rememberPermissions,
} from '../../src/api/permissionsCache';

describe('permissionsCache', () => {
  afterEach(() => {
    clearPermissionsCache();
  });

  it('recuerda y lee por sede', () => {
    const saved = rememberPermissions(snapshot(sampleData.e1Id, sampleData.v1Id));
    expect(readPermissionsCache(sampleData.e1Id)).toBe(saved);
  });

  it('reemplaza versión anterior de la misma sede', () => {
    rememberPermissions(snapshot(sampleData.e1Id, sampleData.v1Id));
    const v2 = rememberPermissions(snapshot(sampleData.e1Id, sampleData.v2Id));
    expect(readPermissionsCache(sampleData.e1Id)).toBe(v2);
  });

  it('clear vacía todo', () => {
    rememberPermissions(snapshot(sampleData.e1Id, sampleData.v1Id));
    clearPermissionsCache();
    expect(readPermissionsCache(sampleData.e1Id)).toBeUndefined();
  });
});