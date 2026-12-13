import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appPlatformLinks,
  CREATE_ESTABLISHMENT_CTA_PATH,
  joinLeadsEndpoint,
  mailtoUrl,
  PUBLIC_NAV,
  publicContact,
  whatsappChatUrl,
} from './siteConfig';

/**
 * La configuración pública nunca inventa datos: sin variable, el canal no
 * existe y la interfaz lo declara. Estos tests fijan ese contrato.
 */

const ENV_KEYS = [
  'VITE_SITE_CONTACT_EMAIL',
  'VITE_SITE_WHATSAPP',
  'VITE_SITE_HOURS',
  'VITE_SITE_LOCATION',
  'VITE_JOIN_LEADS_ENDPOINT',
  'VITE_APP_IOS_URL',
  'VITE_APP_ANDROID_URL',
  'VITE_APP_WEB_URL',
] as const;

beforeEach(() => {
  ENV_KEYS.forEach((key) => vi.stubEnv(key, ''));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('publicContact', () => {
  it('devuelve canales nulos cuando no hay configuración', () => {
    expect(publicContact()).toEqual({
      email: null,
      whatsappPhone: null,
      whatsappDisplay: null,
      hours: null,
      location: null,
    });
    expect(whatsappChatUrl()).toBeNull();
    expect(mailtoUrl()).toBeNull();
  });

  it('normaliza el WhatsApp y conserva el número tal como se escribió', () => {
    vi.stubEnv('VITE_SITE_CONTACT_EMAIL', '  hola@globalsport.co  ');
    vi.stubEnv('VITE_SITE_WHATSAPP', '300 123 4567');
    vi.stubEnv('VITE_SITE_HOURS', 'Lunes a viernes, 8:00 a 18:00');
    vi.stubEnv('VITE_SITE_LOCATION', 'Bogotá');

    const contact = publicContact();
    expect(contact.email).toBe('hola@globalsport.co');
    expect(contact.whatsappPhone).toBe('573001234567');
    expect(contact.whatsappDisplay).toBe('300 123 4567');
    expect(contact.hours).toBe('Lunes a viernes, 8:00 a 18:00');
    expect(contact.location).toBe('Bogotá');
  });

  it('descarta un WhatsApp inválido en vez de mostrarlo a medias', () => {
    vi.stubEnv('VITE_SITE_WHATSAPP', '12345');

    const contact = publicContact();
    expect(contact.whatsappPhone).toBeNull();
    expect(contact.whatsappDisplay).toBeNull();
    expect(whatsappChatUrl()).toBeNull();
  });
});

describe('enlaces de contacto', () => {
  it('codifica el mensaje de WhatsApp', () => {
    vi.stubEnv('VITE_SITE_WHATSAPP', '573001234567');

    expect(whatsappChatUrl('Hola, quiero reservar una cancha')).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent('Hola, quiero reservar una cancha')}`,
    );
    expect(whatsappChatUrl()).toBe('https://wa.me/573001234567');
  });

  it('arma el mailto con asunto y cuerpo', () => {
    vi.stubEnv('VITE_SITE_CONTACT_EMAIL', 'hola@globalsport.co');

    const url = mailtoUrl('Consulta', 'Necesito ayuda');
    expect(url).not.toBeNull();
    const parsed = new URL(url ?? '');
    expect(parsed.protocol).toBe('mailto:');
    expect(parsed.pathname).toBe('hola@globalsport.co');
    expect(parsed.searchParams.get('subject')).toBe('Consulta');
    expect(parsed.searchParams.get('body')).toBe('Necesito ayuda');
  });
});

describe('appPlatformLinks', () => {
  it('deja cada plataforma sin URL para que se muestre «Próximamente»', () => {
    const links = appPlatformLinks();
    expect(links.map((link) => link.id)).toEqual(['ios', 'android', 'web']);
    expect(links.every((link) => link.url === null)).toBe(true);
  });

  it('configura cada plataforma de forma independiente', () => {
    vi.stubEnv('VITE_APP_ANDROID_URL', 'https://play.google.com/store/apps/details?id=com.gs');

    const links = appPlatformLinks();
    const byId = Object.fromEntries(links.map((link) => [link.id, link.url]));
    expect(byId.android).toBe('https://play.google.com/store/apps/details?id=com.gs');
    expect(byId.ios).toBeNull();
    expect(byId.web).toBeNull();
  });
});

describe('destino del formulario de sedes', () => {
  it('no está configurado por defecto', () => {
    expect(joinLeadsEndpoint()).toBeNull();
  });

  it('toma el endpoint configurado', () => {
    vi.stubEnv('VITE_JOIN_LEADS_ENDPOINT', 'https://api.globalsport.co/public/leads');
    expect(joinLeadsEndpoint()).toBe('https://api.globalsport.co/public/leads');
  });
});

describe('navegación pública', () => {
  it('expone el CTA de alta y la sección de sedes', () => {
    expect(CREATE_ESTABLISHMENT_CTA_PATH).toBe('/crear-establecimiento');
    expect(PUBLIC_NAV.map((item) => item.to)).toContain('/unete');
    expect(PUBLIC_NAV.map((item) => item.to)).toContain('/eventos-publicos');
  });
});
