import type { EstablishmentMembership } from '../../../../src/api/venue';

export function membership(
  id: string,
  role: 'owner' | 'staff',
  status: 'active' | 'suspended' | 'invited',
  name: string,
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'est-1',
    status,
    user: { email: `${id}@sede.test`, displayName: name },
    groups: [{ slug: role, name: role }],
  };
}

export const mockEstablishmentId = 'est-1';

export const makeCases = () => ([
  membership('m-owner', 'owner', 'active', 'Dora Dueña'),
  membership('m-admin', 'staff', 'active', 'Ana Admin'),
  membership('m-sus', 'staff', 'suspended', 'Sara Suspendida'),
]);

export const mockMembership = 'm-new';

export const mockMembership2 = 'staff';

export const mockMembership3 = 'invited';

export const mockMembership4 = 'Nuevo';

export const makeIdentificadorDelUsuarioInput = () => ({
  target: { value: '3f8a2c94-1b7d-4e55-9a0c-4c2f1f2a9b71' },
});

export const makeIdentificadorDelUsuarioInput2 = () => ({
  target: { value: 'ana@example.com' },
});

export const mockMembership5 = 'm-admin';

export const mockMembership6 = 'suspended';

export const mockMembership7 = 'Ana Admin';

export const makeBuscarInput = () => ({ target: { value: 'ana' } });
