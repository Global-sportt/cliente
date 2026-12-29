export const context = {
  establishmentId: 'est-1',
  plan: { id: 'basic', name: 'Básico' },
  permissions: {
    'establishment:read': 'establishment',
    'convocatorias:create': 'own',
    'clave:invalida': 'global',
  },
  capabilities: ['eventos.gestionar', 'noticias.crear', 'noticias.crear', 7],
};

export const makeEstablishmentId = () => ({ establishmentId: 'est-1' });

export const makeHttp200Context = () => ({ status: 200, data: context });

export const mockEstablishmentId = 'est-1';

export const makeHttp200Response = () => ({
  status: 200,
  data: { ...context, establishmentId: 'est-2' },
});

export const sampleData = {
  noticiasCrear: 'noticias.crear',
  convocatoriasLanzar: 'convocatorias.lanzar',
} as const;
