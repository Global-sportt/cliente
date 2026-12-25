import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SITE_NAME, usePageMeta } from '../lib/seo';

/**
 * Ruta inexistente. Sin servidor que responda 404 real (SPA), la respuesta
 * HTTP es 200: `noindex` evita que el buscador indexe este contenido.
 *
 * El copy y las acciones se adaptan al contexto: dentro del panel se ofrece
 * volver a `/panel`; en el sitio público, al inicio y al catálogo de sedes.
 */
export function NotFoundPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isPanelContext = pathname === '/panel' || pathname.startsWith('/panel/');

  usePageMeta({
    title: isPanelContext
      ? `Esta página no existe | Panel | ${SITE_NAME}`
      : `Esta página no existe | ${SITE_NAME}`,
    description: isPanelContext
      ? 'La ruta no existe en el panel de Global Sport. Vuelve al panel para seguir gestionando tu sede.'
      : 'El enlace puede estar roto o la página se movió. Vuelve al inicio de Global Sport para reservar tu próxima cancha.',
    noindex: true,
  });

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      void navigate(-1);
      return;
    }
    void navigate('/');
  }

  return (
    <main className="not-found" aria-labelledby="not-found-title">
      <div className="not-found-shell">
        <div className="not-found-visual" aria-hidden="true">
          <span className="not-found-visual-code">404</span>
          <svg
            className="not-found-art"
            viewBox="0 0 480 420"
            role="presentation"
            focusable="false"
          >
            <defs>
              <linearGradient id="nf-pitch" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#082b55" />
                <stop offset="58%" stopColor="#0a4a86" />
                <stop offset="100%" stopColor="#087cc1" />
              </linearGradient>
              <radialGradient id="nf-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#b7f23a" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#b7f23a" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="nf-ball" cx="35%" cy="30%" r="75%">
                <stop offset="0%" stopColor="#e9ffad" />
                <stop offset="52%" stopColor="#b7f23a" />
                <stop offset="100%" stopColor="#76d900" />
              </radialGradient>
              <clipPath id="nf-frame">
                <rect width="480" height="420" rx="34" />
              </clipPath>
            </defs>

            <g clipPath="url(#nf-frame)">
              <rect width="480" height="420" fill="url(#nf-pitch)" />
              <circle cx="92" cy="64" r="150" fill="url(#nf-glow)" />
              <circle cx="430" cy="390" r="170" fill="url(#nf-glow)" opacity="0.5" />

              <g opacity="0.16" stroke="#ffffff" strokeWidth="1">
                <path d="M0 105H480M0 210H480M0 315H480" />
                <path d="M120 0V420M240 0V420M360 0V420" />
              </g>

              <g transform="rotate(-7 240 214)">
                <rect
                  x="62"
                  y="74"
                  width="356"
                  height="280"
                  rx="10"
                  fill="rgba(255,255,255,0.04)"
                  stroke="#ffffff"
                  strokeOpacity="0.72"
                  strokeWidth="3"
                />
                <path
                  d="M62 214H418"
                  stroke="#ffffff"
                  strokeOpacity="0.65"
                  strokeWidth="2.5"
                />
                <circle
                  cx="240"
                  cy="214"
                  r="46"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.65"
                  strokeWidth="2.5"
                />
                <circle cx="240" cy="214" r="5" fill="#b7f23a" />
                <rect
                  x="156"
                  y="74"
                  width="168"
                  height="62"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                />
                <rect
                  x="206"
                  y="74"
                  width="68"
                  height="24"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                />
                <circle cx="240" cy="152" r="3" fill="#ffffff" fillOpacity="0.5" />
                <rect
                  x="156"
                  y="292"
                  width="168"
                  height="62"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                />
                <rect
                  x="206"
                  y="322"
                  width="68"
                  height="24"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                />
                <circle cx="240" cy="276" r="3" fill="#ffffff" fillOpacity="0.5" />
              </g>

              <path
                className="not-found-trail"
                d="M254 197C302 152 342 116 378 96"
                fill="none"
                stroke="#b7f23a"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="1 14"
              />

              <ellipse cx="384" cy="146" rx="34" ry="10" fill="rgba(4,20,40,0.35)" />
              <g className="not-found-ball">
                <circle cx="384" cy="92" r="36" fill="url(#nf-ball)" />
                <circle
                  cx="384"
                  cy="92"
                  r="36"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.55"
                  strokeWidth="2"
                />
                <path
                  d="M384 80l11 8-4 13h-14l-4-13z"
                  fill="#082b55"
                  fillOpacity="0.82"
                />
                <g
                  stroke="#082b55"
                  strokeOpacity="0.45"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <path d="M384 80V58" />
                  <path d="M395 88l19-11" />
                  <path d="M391 101l12 20" />
                  <path d="M377 101l-12 20" />
                  <path d="M373 88l-19-11" />
                </g>
              </g>

              <g
                fill="none"
                stroke="#b7f23a"
                strokeLinecap="round"
                strokeWidth="4"
                opacity="0.9"
              >
                <path d="M30 58V36h22" />
                <path d="M450 362v22h-22" />
              </g>
            </g>

            <rect
              x="1.5"
              y="1.5"
              width="477"
              height="417"
              rx="33"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="3"
            />
          </svg>
        </div>

        <div className="not-found-content">
          <Link
            to="/"
            className="wordmark wordmark-dark not-found-wordmark"
            aria-label="Global Sport"
          >
            Global<span>Sport</span>
          </Link>

          <p className="eyebrow not-found-eyebrow">
            {isPanelContext ? 'Panel · Error 404' : 'Error 404'}
          </p>

          <h1 id="not-found-title">Esta página no existe</h1>

          <p className="not-found-copy">
            {isPanelContext
              ? 'La ruta no existe o cambió de lugar. Vuelve al panel para seguir gestionando tu sede.'
              : 'El enlace puede estar roto o la página se movió. Vuelve al inicio para seguir reservando tu próxima cancha.'}
          </p>

          <div
            className="not-found-actions"
            role="group"
            aria-label="Acciones para continuar"
          >
            {isPanelContext ? (
              <>
                <Link className="button button-primary" to="/panel">
                  Volver al panel
                </Link>
                <Link className="button button-ghost" to="/">
                  Ir al inicio
                </Link>
              </>
            ) : (
              <Link className="button button-primary" to="/">
                Volver al inicio
              </Link>
            )}

            {!isPanelContext && (
              <Link className="button button-ghost" to="/sedes">
                Explorar sedes
              </Link>
            )}

            <button type="button" className="button button-ghost not-found-back" onClick={handleBack}>
              <svg
                viewBox="0 0 20 20"
                width="18"
                height="18"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M11.5 4.5 6 10l5.5 5.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Volver atrás
            </button>
          </div>

          <p className="not-found-note">
            {isPanelContext ? (
              'Tu sesión y tu sede siguen activas. Revisa la dirección o vuelve al panel para continuar.'
            ) : (
              <>
                ¿Comparando opciones?{' '}
                <Link to="/planes">Conoce los planes</Link>.
              </>
            )}
          </p>
        </div>
      </div>
    </main>
  );
}
