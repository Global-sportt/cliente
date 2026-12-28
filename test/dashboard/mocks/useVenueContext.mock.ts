export const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['owner'] },
  ],
  pendingEstablishments: false,
};

export const mockCreatedAt = '2026-01-01T00:00:00.000Z';

export const makeUseOwnerCourtsResponse = () => ({
  venues: [],
  pendingEstablishments: true,
});

export const sampleData = {
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  sedeInexistente: 'sede-inexistente',
  e2Id: 'e2',
} as const;
