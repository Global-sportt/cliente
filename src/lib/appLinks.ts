/**
 * Enlaces de descarga de la app.
 *
 * Mismo contrato que el sitio público (`cliente-cu-sitio`, `siteConfig.ts`):
 * las URL llegan por variables `VITE_*` y ninguna se inventa. Una plataforma
 * sin URL publicada se muestra como «Próximamente», no como enlace vacío.
 */

function envValue(key: string): string | null {
  const raw = (import.meta.env as Record<string, string | undefined>)[key];
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value === '' ? null : value;
}

export type AppPlatformId = 'ios' | 'android' | 'web';

export interface AppPlatformLink {
  id: AppPlatformId;
  label: string;
  detail: string;
  /** `null` mientras no haya URL publicada: la interfaz dice «Próximamente». */
  url: string | null;
}

/** Cada plataforma es independiente: falta una y las demás siguen igual. */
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
