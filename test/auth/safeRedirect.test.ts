import { sampleData, mockBase, makeCases, makeCases2 } from './mocks/safeRedirect.mock';
import { describe, expect, it } from 'vitest';
import { safeInternalPath } from '../../src/auth/safeRedirect';

/**
 * El `from` del login viaja por la URL del callback de Google y por el estado
 * de navegación. Estos casos son los que un `startsWith('//')` deja pasar y el
 * navegador resuelve contra otro host.
 */
describe('safeInternalPath', () => {
  const base = mockBase;

  it.each(makeCases())(
    'acepta la ruta interna %s',
    (value) => {
      expect(safeInternalPath(value, base)).toBe(value);
    },
  );

  it('conserva las rutas codificadas que el router ya resuelve', () => {
    expect(safeInternalPath(sampleData.p61nelReservasRoute, base)).toBe('/p%61nel/reservas');
    expect(safeInternalPath(sampleData.panelE1EspaciosRoute, base)).toBe(
      '/panel/e1/espacios//',
    );
  });

  it.each(makeCases2())('rechaza %s', (value) => {
    expect(safeInternalPath(value, base)).toBeUndefined();
  });

  it('rechaza una ruta relativa que no empieza en la raíz', () => {
    expect(safeInternalPath(sampleData.panelReservas, base)).toBeUndefined();
  });

  it('rechaza el destino que el navegador resolvería fuera del sitio', () => {
    // `URL` mantiene `/..//otro.host` en el origen propio, pero el historial lo
    // normaliza a `//otro.host`: la ruta efectiva empieza por `//`.
    expect(new URL('/..//evil.test', base).pathname).toBe('//evil.test');
    expect(safeInternalPath(sampleData.evilTestRoute, base)).toBeUndefined();
  });

  it('acepta una ruta con segmentos relativos que siguen siendo internos', () => {
    expect(new URL('/./panel/reservas', base).origin).toBe(base);
    expect(safeInternalPath(sampleData.panelReservasRoute, base)).toBe('/./panel/reservas');
  });
});
