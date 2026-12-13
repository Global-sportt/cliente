import { appPlatformLinks } from '../../lib/appLinks';

/**
 * Descarga de la app desde la ficha pública. Las URL vienen de configuración
 * (`VITE_APP_*_URL`); la plataforma sin URL se anuncia como «Próximamente» en
 * vez de mostrar un enlace roto.
 */
export function AppDownload({ id = 'descargar-app' }: { id?: string }) {
  const platforms = appPlatformLinks();

  return (
    <section className="geo-app-download" id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Descarga la app</h2>
      <p className="geo-muted">
        Reserva y paga desde el celular. Las tiendas se publican por plataforma.
      </p>
      <ul className="geo-app-platforms">
        {platforms.map((platform) => (
          <li key={platform.id} className="geo-app-platform">
            <span className="geo-app-platform-name">
              {platform.label}
              <span className="geo-app-platform-detail">{platform.detail}</span>
            </span>
            {platform.url ? (
              <a
                className="button button-ghost"
                href={platform.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Descargar para ${platform.label} en ${platform.detail}`}
              >
                Descargar
              </a>
            ) : (
              <span className="pill pill-muted">Próximamente</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
