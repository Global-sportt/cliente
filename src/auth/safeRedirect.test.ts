import { describe, expect, it } from 'vitest';
import { safeInternalPath } from './safeRedirect';

/**
 * El `from` del login viaja por la URL del callback de Google y por el estado
 * de navegación. Estos casos son los que un `startsWith('//')` deja pasar y el
 * navegador resuelve contra otro host.
 */
describe('safeInternalPath', () => {
  const base = 'https://portal.test';

  it.each(['/panel/reservas', '/cuenta?origen=correo', '/panel/reservas#hoy'])(
    'acepta la ruta interna %s',
    (value) => {
      expect(safeInternalPath(value, base)).toBe(value);
    },
  );

  it('conserva las rutas codificadas que el router ya resuelve', () => {
    expect(safeInternalPath('/p%61nel/reservas', base)).toBe('/p%61nel/reservas');
    expect(safeInternalPath('/panel/e1/espacios//', base)).toBe(
      '/panel/e1/espacios//',
    );
  });

  it.each([
    'https://evil.test/panel',
    '//evil.test/panel',
    '/..//evil.test/panel',
    '/\\evil.test/panel',
    '/\t/evil.test',
    'javascript:alert(1)',
    '',
    null,
    undefined,
  ])('rechaza %s', (value) => {
    expect(safeInternalPath(value, base)).toBeUndefined();
  });

  it('rechaza una ruta relativa que no empieza en la raíz', () => {
    expect(safeInternalPath('panel/reservas', base)).toBeUndefined();
  });

  it('rechaza el destino que el navegador resolvería fuera del sitio', () => {
    // `URL` mantiene `/..//otro.host` en el origen propio, pero el historial lo
    // normaliza a `//otro.host`: la ruta efectiva empieza por `//`.
    expect(new URL('/..//evil.test', base).pathname).toBe('//evil.test');
    expect(safeInternalPath('/..//evil.test', base)).toBeUndefined();
  });

  it('acepta una ruta con segmentos relativos que siguen siendo internos', () => {
    expect(new URL('/./panel/reservas', base).origin).toBe(base);
    expect(safeInternalPath('/./panel/reservas', base)).toBe('/./panel/reservas');
  });
});
