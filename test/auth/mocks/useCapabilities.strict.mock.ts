export const snapshot = {
  establishmentId: 'e1',
  plan: { id: 'basic', name: 'Básico' },
  permissions: {},
  capabilities: ['eventos.gestionar'],
};

export const makeHttp200Snapshot = () => ({ status: 200, data: snapshot });

export const makeForbiddenError = () => ({ status: 403, data: { code: 'FORBIDDEN' as const } });

export const makeNotFoundError = () => ({ status: 404, data: { code: 'NOT_FOUND' as const } });

export const makeInternalError = () => ({ status: 500, data: { code: 'INTERNAL' as const } });

export const sampleData = {
  e1Id: 'e1',
} as const;
