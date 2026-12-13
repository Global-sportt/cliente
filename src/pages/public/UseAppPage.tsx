import { Link } from 'react-router-dom';
import { usePageMeta } from '../../public/pageMeta';
import { appPlatformLinks, CREATE_ESTABLISHMENT_CTA_PATH } from '../../public/siteConfig';

/**
 * Usar la app (`/usar-la-app`).
 *
 * Cada plataforma se toma de la configuración pública. Si falta la URL, la
 * tarjeta muestra «Próximamente» como texto y no como enlace. Vive fuera del
 * asistente de alta de sede: es una página informativa del sitio.
 */
export function UseAppPage() {
  const platforms = appPlatformLinks();

  usePageMeta({
    title: 'Usar la app · Global Sport',
    description:
      'Cómo usar Global Sport desde el celular o el navegador: reserva, enlace de pago y gestión de tu sede.',
    path: '/usar-la-app',
  });

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Usar la app</p>
        <h1>Global Sport en tu teléfono</h1>
        <p className="site-section-lede">
          La cuenta del jugador y el panel de la sede funcionan desde el navegador. Las aplicaciones
          móviles se publican por plataforma; si una todavía no tiene enlace, aparece como
          «Próximamente».
        </p>
      </header>

      <section className="site-section" aria-labelledby="plataformas-titulo">
        <h2 id="plataformas-titulo">Plataformas</h2>
        <ul className="site-card-grid">
          {platforms.map((platform) => (
            <li key={platform.id} className="site-card">
              <h3>
                {platform.label} <span className="site-card-detail">{platform.detail}</span>
              </h3>
              {platform.url ? (
                <a href={platform.url} target="_blank" rel="noopener noreferrer">
                  Abrir {platform.label}
                  <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
                </a>
              ) : (
                <p>
                  <span className="pill pill-muted">Próximamente</span>
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="site-section" aria-labelledby="como-usar-titulo">
        <h2 id="como-usar-titulo">Qué puedes hacer desde la app</h2>
        <ul className="site-list">
          <li>Buscar sedes y horarios y reservar tu cancha.</li>
          <li>Pagar con tarjeta desde el enlace público de la reserva.</li>
          <li>Como sede, revisar reservas, compartir enlaces de pago y seguir el recaudo.</li>
        </ul>
        <div className="site-inline-actions">
          <Link className="button button-primary" to="/registro">
            Crear mi cuenta
          </Link>
          <Link className="button button-ghost" to={CREATE_ESTABLISHMENT_CTA_PATH}>
            Registrar mi sede
          </Link>
        </div>
      </section>

      <section className="site-section" aria-labelledby="app-nota">
        <h2 id="app-nota">Sobre este lanzamiento</h2>
        <p>
          Las URL de descarga se configuran por separado para iOS, Android y web. Una plataforma sin
          URL publicada no abre una página vacía: queda marcada como pendiente hasta que exista el
          enlace.
        </p>
      </section>
    </div>
  );
}
