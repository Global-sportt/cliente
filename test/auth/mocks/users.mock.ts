export const makeOwnerUser = () => ({ displayName: 'Ana Pérez', email: 'ana@mock.test' });

export const makeOwnerVenues = () => ([{ id: 'est-1', name: 'Sede Norte', groups: ['owner'] }]);

export const makeProfileUser = () => ({
  id: 'u1',
  email: 'ana@mock.test',
  displayName: 'Ana Pérez',
  emailVerified: true,
  avatarUrl: null as string | null,
  birthDate: null as string | null,
  locale: 'es-CO',
  status: 'active',
  createdAt: '2026-01-15T00:00:00.000Z',
});

export const makePanelUser = () => ({ displayName: 'Ana', email: 'ana@mock.test' });

export const makeAccountUser = () => ({ id: 'user-1', displayName: 'Ana', email: 'ana@mock.test' });
