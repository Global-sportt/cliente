/**
 * Destino interno del portal a partir de un valor que puede venir de la URL
 * (`?from=`) o del estado de navegación.
 *
 * Comprobar el primer carácter no basta: `/..//otro.host`, `/\otro.host` o un
 * tabulador antes de `//` se resuelven como una URL externa al navegar. Por eso
 * se valida la URL **efectiva**: el valor debe ser una ruta absoluta del sitio,
 * con el mismo origen que la aplicación y protocolo http(s). Se devuelve el
 * valor original —sin normalizar— para no romper las rutas codificadas que el
 * router ya resuelve (`/p%61nel/reservas`).
 */
export function safeInternalPath(
  value: string | null | undefined,
  base: string = defaultBase(),
): string | undefined {
  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return undefined;
  }
  let origin: string;
  let resolved: URL;
  try {
    origin = new URL(base).origin;
    resolved = new URL(value, base);
  } catch {
    return undefined;
  }
  if (resolved.origin !== origin) return undefined;
  if (!/^https?:$/.test(resolved.protocol)) return undefined;
  /**
   * El router entrega la ruta al historial, que resuelve `//host` como
   * protocolo-relativa antes de normalizar `..`: `/..//host` sigue siendo el
   * mismo origen para `URL`, pero el navegador sale del sitio. Por eso también
   * se rechaza una ruta efectiva que empiece por `//`.
   */
  if (resolved.pathname.startsWith('//')) return undefined;
  return value;
}

function defaultBase(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://localhost';
}
