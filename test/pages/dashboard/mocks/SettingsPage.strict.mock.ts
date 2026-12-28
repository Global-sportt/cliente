export const teamLink = { name: 'Administrar usuarios' };

export const makeHttp200Null = () => ({ status: 200, data: null });

export const mockSelectEstablishment = 'est-1';

export const mockSelectEstablishment2 = 'est-2';

export const makeCases = () => ([
  { status: 403, message: 'Sin acceso a la sede.' },
  { status: 503, message: 'Servicio no disponible.' },
]);

export const mockCode = 'PERMISSIONS_ERROR';

export const sampleData = {
  role: 'owner',
  membershipStatus: 'active',
} as const;
