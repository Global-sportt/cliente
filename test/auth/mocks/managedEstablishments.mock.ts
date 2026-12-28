import type { MyEstablishment } from '../../../src/api/establishments';

const venue = (groups: string[], status: MyEstablishment['status'] = 'active'): MyEstablishment => ({
  id: 'e1',
  name: 'Sede',
  slug: 'sede',
  status,
  groups,
});

export const makeHasActiveVenueMembership = () => ([venue(['player'])]);

export const makeHasActiveVenueMembership2 = () => ([venue(['owner'], 'suspended')]);

export const makeManagedEstablishments = () => ([venue(['player']), venue(['owner'])]);

export const makePostLoginPath = () => ([venue(['owner'])]);

export const makePostLoginPath2 = () => ([venue(['staff'])]);

export const sampleData = {
  eventosPublicosRoute: '/eventos-publicos',
  eventosPublicosEv1Route: '/eventos-publicos/ev-1',
  eVENTOSPUBLICOSEv1Route: '/EVENTOS-PUBLICOS/ev-1/?origen=correo',
  eventosPublicosEv1InscripcionRoute: '/eventos-publicos/ev-1/inscripcion',
  eventosRoute: '/eventos',
  panelEventosRoute: '/panel/eventos',
  evilExampleEventosPublicosRoute: '//evil.example/eventos-publicos',
  panelEstablecimientosRoute: '/panel/establecimientos',
  panelRoute: '/panel',
  panelCalendarioRoute: '/panel/calendario',
  pANELCalendarioRoute: '/PANEL/calendario',
} as const;
