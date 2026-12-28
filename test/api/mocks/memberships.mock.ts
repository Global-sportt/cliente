export const membership = {
  id: 'm1',
  establishmentId: 'e1',
  userId: 'u2',
  email: 'ana@mock.test',
  displayName: 'Ana',
  groupSlug: 'staff',
  status: 'active',
  createdAt: '2026-12-01T10:00:00.000Z',
};

export const makeHttp201Membership = () => ({ status: 201, data: membership });

export const mockAddMembership = 'e 1';

export const makeAddMembership = () => ({ userId: 'u2', groupSlug: 'staff' as const });

export const makeHttp200Membership = () => ({ status: 200, data: membership });

export const mockUpdateMembership = 'e1';

export const mockUpdateMembership2 = 'm 1';

export const makeSuspendedUpdateMembership = () => ({ status: 'suspended' as const });

export const makeRemovedStatus = () => ({ status: 200, data: { ...membership, status: 'removed' as const } });

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'second@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'first@example.test';

export const sampleData = {
  e1Id: 'e1',
  m1Id: 'm1',
} as const;
