import type { PermissionsSnapshot } from '../../../src/api/permissions';

export function snapshot(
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

export const sampleData = {
  e1Id: 'e1',
  v1Id: 'v1',
  v2Id: 'v2',
} as const;
