export const mockBase = 'https://portal.test';

export const makeCases = () => (['/panel/reservas', '/cuenta?origen=correo', '/panel/reservas#hoy']);

export const makeCases2 = () => ([
  'https://evil.test/panel',
  '//evil.test/panel',
  '/..//evil.test/panel',
  '/\\evil.test/panel',
  '/\t/evil.test',
  'javascript:alert(1)',
  '',
  null,
  undefined,
]);

export const sampleData = {
  p61nelReservasRoute: '/p%61nel/reservas',
  panelE1EspaciosRoute: '/panel/e1/espacios//',
  panelReservas: 'panel/reservas',
  evilTestRoute: '/..//evil.test',
  panelReservasRoute: '/./panel/reservas',
} as const;
