export const ENV_KEYS = [
  'VITE_SITE_CONTACT_EMAIL',
  'VITE_SITE_WHATSAPP',
  'VITE_SITE_HOURS',
  'VITE_SITE_LOCATION',
  'VITE_JOIN_LEADS_ENDPOINT',
  'VITE_APP_IOS_URL',
  'VITE_APP_ANDROID_URL',
  'VITE_APP_WEB_URL',
] as const;

export const mockEmail = 'hola@globalsport.test';

export const makeKeyDown = () => ({ key: 'Escape' });

export const mockStubEnv = 'https://apps.apple.com/app/id1';

export const mockEmail2 = 'hola@globalsport.co';

export const makeInput = () => ({ target: { value: 'tarjeta' } });

export const makeInput2 = () => ({ target: { value: 'helicoptero' } });

export const mockSlug = "terminos";

export const mockSlug2 = "inexistente";

export const makeNombreDelNegocioInput = () => ({
  target: { value: 'Canchas El Estadio' },
});

export const makeCiudadInput = () => ({ target: { value: 'Medellín' } });

export const makeNombreDeLaPersonaDeContactoInput = () => ({
  target: { value: 'Ana Pérez' },
});

export const makeTelefonoOWhatsAppInput = () => ({
  target: { value: '3001112233' },
});

export const makeCorreoDeContactoInput = () => ({
  target: { value: 'ana@sede.co' },
});

export const mockStubEnv2 = 'https://api.globalsport.co/public/leads';

export const makeFnResponse = () => ({ ok: true, status: 201 });

export const sampleData = {
  faqRoute: '/faq',
  terminosRoute: '/terminos',
  inexistenteRoute: '/inexistente',
  uneteRoute: '/unete',
} as const;
