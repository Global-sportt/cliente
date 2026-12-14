/**
 * Superficie exportable para integradores (landing).
 *
 * `NewsSpotlight` no depende del router, del store ni del cliente HTTP: se
 * importa desde otro repositorio y se alimenta con `items`. Los helpers puros
 * permiten proyectar datos propios al mismo contrato sin duplicar reglas.
 */
export { NewsSpotlight } from './NewsSpotlight';
export type { NewsSpotlightItem, NewsSpotlightProps } from './NewsSpotlight';

export {
  formatNewsDate,
  newsHref,
  newsScopeLabel,
  newsSummary,
  toNewsSummary,
} from '../../public/news';
export type { NewsScope, NewsSummary } from '../../public/news';
