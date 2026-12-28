export const makeUser = () => ({ displayName: 'Ana Pérez', email: 'ana@mock.test' });

export const makeSet = () => ([
  'establishment:read',
  'space:read',
  'booking:read',
  'price:read',
  'price:manage',
  'payment:read',
  'report:read',
  'establishment:update',
  'eventos:read',
]);

export const makeSet2 = () => (['noticias.crear', 'eventos.gestionar']);

export const makeSet3 = () => (['shift:read']);

export const makeSet4 = () => (['establishment:read']);

export const makeSet5 = () => (['news:create']);

export const makeSet6 = () => (['noticias.crear']);

export const sampleData = {
  panelTurnosRoute: '/panel/turnos',
} as const;
