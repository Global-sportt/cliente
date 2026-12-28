import { type JoinLeadValues } from '../../../src/public/joinLead';

export const validValues: JoinLeadValues = {
  businessName: '  Canchas El Estadio ',
  city: ' Medellín ',
  sports: ['futbol', 'padel'],
  contactName: ' Ana Pérez ',
  contactEmail: ' ana@sede.co ',
  contactPhone: ' +57 300 111 2233 ',
  consent: true,
};

export const makeSafeParse = () => ({ ...validValues, consent: false });

export const makeSafeParse2 = () => ({ ...validValues, contactEmail: 'no-es-correo' });

export const makeSafeParse3 = () => ({ ...validValues, businessName: '   ' });

export const makeFnResponse = () => ({ ok: true, status: 201 });

export const mockEndpoint = 'https://api.globalsport.co/public/leads';

export const makeFnResponse2 = () => ({ ok: false, status: 500 });
