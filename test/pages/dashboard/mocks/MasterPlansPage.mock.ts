export const plans = [
  {
    id: 'basic',
    name: 'Básico',
    benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
  },
];

export const capabilities = [
  {
    code: 'eventos.gestionar',
    name: 'Eventos deportivos',
    description: 'Crear competencias',
  },
  {
    code: 'noticias.crear',
    name: 'Noticias',
    description: 'Publicar noticias',
  },
];

export const makeCases = () => (['/panel/admin/planes']);

export const makeAdminPlanResponse = () => ({
  id: 'plan-competencias',
  name: 'Plan competencias',
  benefits: [{ capability: 'noticias.crear', label: 'Publicar noticias' }],
});

export const makeNombreInput = () => ({
  target: { value: 'Plan competencias' },
});

export const makeCapacidadInput = () => ({
  target: { value: 'noticias.crear' },
});

export const makeTextoVisibleInput = () => ({
  target: { value: 'Publicar noticias' },
});

export const makeNombreInput2 = () => ({ target: { value: 'ab' } });
