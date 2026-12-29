import type { EstablishmentMembership } from '../../../src/api/venue';

export function membership(
  id: string,
  status: string,
  groups: string[],
  name: string | null = `Persona ${id}`,
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'est-1',
    status,
    user: { email: `${id}@sede.test`, displayName: name },
    groups: groups.map((slug) => ({ slug, name: slug })),
  };
}

export const mockMembership = 'owner';

export const mockMembership2 = 'active';

export const makeMembership = () => (['owner']);

export const mockMembership3 = 'owner-2';

export const mockMembership4 = 'admin';

export const makeMembership2 = () => (['staff']);

export const mockMembership5 = 'Ana Admin';

export const mockMembership6 = 'invited';

export const mockMembership7 = 'suspended';

export const makeCanReactivate = () => ({ isPlatformAdmin: false });

export const makeCanReactivate2 = () => ({ isPlatformAdmin: true });

export const makeInvitedFilterTeam = () => ({ status: 'invited' as const });

export const makeFilterTeam = () => ({ query: 'ana' });

export const makeFilterTeam2 = () => ({ query: 'sede.test' });

export const makeRemovedFilterTeam = () => ({ status: 'removed' as const });

export const mockEmail = 'ana@example.com';

export const sampleData = {
  status: 'suspended',
  role: 'owner',
  isUserIdInput: ' 3f8a2c94-1b7d-4e55-9a0c-4c2f1f2a9b71 ',
  isUserIdInput2: '123',
} as const;
