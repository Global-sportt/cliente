export const makeHttp200Response = () => ({
  status: 200,
  data: [
    {
      id: 'basic',
      name: 'Básico',
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    },
  ],
});

export const makeHttp200Id = () => ({
  status: 200,
  data: {
    id: 'premium',
    name: 'Premium',
    benefits: [{ capability: 'convocatorias.lanzar', label: 'Convocatorias' }],
  },
});

export const mockFetchAdminPlan = 'premium';

export const makeHttp200Response2 = () => ({
  status: 200,
  data: [
    {
      code: 'eventos.gestionar',
      name: 'Eventos deportivos',
      description: 'Crear competencias',
    },
  ],
});

export const makeHttp201Id = () => ({
  status: 201,
  data: {
    id: 'plan-competencias',
    name: 'Plan competencias',
    benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
  },
});

export const makeAdminPlanInput = () => ({
  name: 'Plan competencias',
  benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
});
