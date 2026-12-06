/** URL base efectiva del API (absoluta o relativa vía proxy). */
export function apiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

/**
 * Portal apuntando a un host real (DLL, staging, etc.).
 * En ese modo no se usan vista previa de rutas ni mocks de reservas/pago.
 */
export function usesRemoteApi(): boolean {
  const base = apiBaseUrl();
  if (base.startsWith('http://') || base.startsWith('https://')) return true;
  if (import.meta.env.PROD && !import.meta.env.DEV) {
    return base === '/api/v1' || base.startsWith('/');
  }
  return false;
}