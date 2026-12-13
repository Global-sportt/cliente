import { normalizeWhatsAppPhone } from '../lib/whatsappShare';

/**
 * Configuración del sitio público.
 *
 * Todo dato de contacto, enlace de tiendas o destino de envío llega por
 * variables `VITE_*`. No se fijan correos, teléfonos ni URLs reales en el
 * código: si la variable no existe, la interfaz lo dice en vez de inventar el
 * dato.
 */

function envValue(key: string): string | null {
  const raw = (import.meta.env as Record<string, string | undefined>)[key];
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value === '' ? null : value;
}

export interface PublicContact {
  /** Correo público de atención. */
  email: string | null;
  /** WhatsApp en dígitos E.164 sin `+`, listo para `wa.me`. */
  whatsappPhone: string | null;
  /** Mismo número tal como lo escribió el operador, para mostrarlo. */
  whatsappDisplay: string | null;
  /** Horario de atención en texto libre. */
  hours: string | null;
  /** Ciudad o cobertura declarada. */
  location: string | null;
}

export function publicContact(): PublicContact {
  const rawWhatsApp = envValue('VITE_SITE_WHATSAPP');
  const phone = rawWhatsApp ? normalizeWhatsAppPhone(rawWhatsApp) : null;

  return {
    email: envValue('VITE_SITE_CONTACT_EMAIL'),
    whatsappPhone: phone,
    whatsappDisplay: phone ? rawWhatsApp : null,
    hours: envValue('VITE_SITE_HOURS'),
    location: envValue('VITE_SITE_LOCATION'),
  };
}

export function whatsappChatUrl(message?: string): string | null {
  const { whatsappPhone } = publicContact();
  if (!whatsappPhone) return null;
  const query = message?.trim() ? `?text=${encodeURIComponent(message.trim())}` : '';
  return `https://wa.me/${whatsappPhone}${query}`;
}

export function mailtoUrl(subject?: string, body?: string): string | null {
  const { email } = publicContact();
  if (!email) return null;
  const params = new URLSearchParams();
  if (subject?.trim()) params.set('subject', subject.trim());
  if (body?.trim()) params.set('body', body);
  const query = params.toString();
  return `mailto:${email}${query ? `?${query}` : ''}`;
}

export interface AppPlatformLink {
  id: 'ios' | 'android' | 'web';
  label: string;
  detail: string;
  /** `null` mientras no haya URL publicada: la interfaz muestra «Próximamente». */
  url: string | null;
}

/**
 * Enlaces de descarga. Cada uno es independiente: si falta uno, esa plataforma
 * queda como «Próximamente» sin afectar a las demás.
 */
export function appPlatformLinks(): AppPlatformLink[] {
  return [
    {
      id: 'ios',
      label: 'iOS',
      detail: 'App Store',
      url: envValue('VITE_APP_IOS_URL'),
    },
    {
      id: 'android',
      label: 'Android',
      detail: 'Google Play',
      url: envValue('VITE_APP_ANDROID_URL'),
    },
    {
      id: 'web',
      label: 'Web',
      detail: 'Desde el navegador',
      url: envValue('VITE_APP_WEB_URL'),
    },
  ];
}

/** Navegación principal del sitio público. */
export const PUBLIC_NAV = [
  { to: '/eventos-publicos', label: 'Eventos' },
  { to: '/como-funciona', label: 'Cómo funciona' },
  { to: '/quienes-somos', label: 'Quiénes somos' },
  { to: '/unete', label: 'Únete' },
  { to: '/faq', label: 'Preguntas' },
  { to: '/contacto', label: 'Contacto' },
] as const;

/** Destino del formulario de sedes interesadas. `null` = envío sin configurar. */
export function joinLeadsEndpoint(): string | null {
  return envValue('VITE_JOIN_LEADS_ENDPOINT');
}

/** Ruta pública que lleva al alta de sede (el asistente vive en el portal). */
export const CREATE_ESTABLISHMENT_CTA_PATH = '/crear-establecimiento';
