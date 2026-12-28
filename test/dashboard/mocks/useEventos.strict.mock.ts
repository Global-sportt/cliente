export const snapshot = (establishmentId: string, manage: boolean) => ({
  version: 'v1',
  establishmentId,
  role: 'owner' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: manage ? { 'eventos:manage': 'establishment' as const } : {},
});

export const makeMockResetResponse = () => ({ id: 'c1' });

export const mockUseCompetitions = 'est-1';

export const makeUseAuthorizedEventVenues = () => (['est-1', 'est-2']);

export const makeUseAuthorizedEventVenues2 = () => (['est-3']);

export const sampleData = {
  c1Id: 'c1',
} as const;
