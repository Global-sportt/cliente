export const venues = [
  { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'active' as const, groups: ['owner'] },
  { id: 'est-2', name: 'Sede Sur', slug: 'sur', status: 'active' as const, groups: ['staff'] },
];

export const mockUseMemberships = 'est-2';

export const makeForbiddenError = () => ({ status: 403, code: 'FORBIDDEN' as const, message: 'falló' });
