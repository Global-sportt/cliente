/** URL base efectiva del API (absoluta o relativa vía proxy). */
export function apiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

/**
 * Portal con backend real: URL absoluta o proxy same-origin (`/api/v1`).
 * En ese modo no se usan vista previa de rutas ni mocks de reservas/pago.
 */
export function usesRemoteApi(): boolean {
  const base = apiBaseUrl();
  if (base.startsWith('http://') || base.startsWith('https://')) return true;
  return base.startsWith('/');
}

/**
 * Clientes de demostración en el selector de códigos (sin API de clientes).
 * Activar con `VITE_OWNER_CONTENT_DEMO=1` si el portal corre sin backend.
 */
export function allowsOwnerContentDemoClients(): boolean {
  const flag = import.meta.env.VITE_OWNER_CONTENT_DEMO;
  if (flag === '1' || flag === 'true') return true;
  if (flag === '0' || flag === 'false') return false;
  return !usesRemoteApi();
}