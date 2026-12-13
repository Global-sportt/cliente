import { Link } from 'react-router-dom';
import { SITE_NAME, usePageMeta } from '../lib/seo';

/**
 * Ruta inexistente. Sin servidor que responda 404 real (SPA), la respuesta
 * HTTP es 200: `noindex` evita que el buscador indexe este contenido.
 */
export function NotFoundPage() {
  usePageMeta({
    title: `Esta página no existe | ${SITE_NAME}`,
    description: 'El enlace puede estar roto o la página se movió.',
    noindex: true,
  });

  return (
    <div className="not-found">
      <p className="eyebrow">404</p>
      <h1>Esta página no existe</h1>
      <p>El enlace puede estar roto o la página se movió.</p>
      <Link className="button button-primary" to="/">
        Volver al inicio
      </Link>
    </div>
  );
}
