const venue = (id: string, status: 'active' | 'invited', groups: string[]) => ({
  id,
  name: `Sede ${id}`,
  slug: id,
  status,
  groups,
});

export const makeCases = () => (['/panel']);

export const makeMyEstablishmentsResponse = () => ([venue('e1', 'active', ['owner'])]);

export const makeMyEstablishmentsResponse2 = () => ([
  venue('e1', 'active', ['owner']),
  venue('e2', 'active', ['staff']),
  venue('e3', 'invited', ['owner']),
]);

export const makeMyEstablishmentsResponse3 = () => ([venue('e3', 'invited', ['owner'])]);

export const makeInternalError = () => ({
  status: 500,
  code: 'INTERNAL' as const,
  message: 'No pudimos cargar tus sedes',
});
