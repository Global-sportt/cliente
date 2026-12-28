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

export const mockEmail = '  hola@globalsport.co  ';

export const mockEmail2 = 'hola@globalsport.co';

export const mockStubEnv = 'https://play.google.com/store/apps/details?id=com.gs';

export const mockStubEnv2 = 'https://api.globalsport.co/public/leads';

export const sampleData = {
  holaQuieroReservarUnaCancha: 'Hola, quiero reservar una cancha',
  consulta: 'Consulta',
  necesitoAyuda: 'Necesito ayuda',
} as const;
