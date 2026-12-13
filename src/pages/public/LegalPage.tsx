import { Link } from 'react-router-dom';
import { legalDocument, legalStatusLabel } from '../../public/legal';
import { usePageMeta } from '../../public/pageMeta';

/**
 * Documento legal versionado (`/terminos`, `/privacidad`, …).
 *
 * La página muestra versión, fecha, estado de revisión y los puntos pendientes.
 * No redacta condiciones: el contenido llega desde `src/public/legal.ts`, que
 * marca cada bloque abierto.
 */
export function LegalPage({ slug }: { slug: string }) {
  const document = legalDocument(slug);

  usePageMeta({
    title: `${document?.title ?? 'Documento legal'} · Global Sport`,
    description: document?.summary,
    path: document?.path,
  });

  if (!document) {
    return (
      <div className="site-page site-page-narrow">
        <section className="site-notice" aria-labelledby="legal-inexistente">
          <h1 id="legal-inexistente">No encontramos ese documento</h1>
          <p>El documento legal que buscas no está publicado.</p>
          <Link className="button button-primary" to="/">
            Volver al inicio
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Legal</p>
        <h1>{document.title}</h1>
        <p className="site-section-lede">{document.summary}</p>

        <dl className="site-legal-meta">
          <div>
            <dt>Versión</dt>
            <dd>v{document.version}</dd>
          </div>
          <div>
            <dt>Última actualización</dt>
            <dd>
              <time dateTime={document.updatedAt}>
                {new Date(`${document.updatedAt}T12:00:00Z`).toLocaleDateString('es-CO', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </time>
            </dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd>
              <span className="pill pill-warn">{legalStatusLabel(document.status)}</span>
            </dd>
          </div>
        </dl>
      </header>

      <nav className="site-anchor-nav" aria-label="Secciones de este documento">
        {document.sections.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.heading}
          </a>
        ))}
        <a href="#historial">Historial de versiones</a>
      </nav>

      {document.sections.map((section) => (
        <section key={section.id} id={section.id} className="site-section site-legal-section">
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph, index) => (
            <p key={`${section.id}-${index}`}>{paragraph}</p>
          ))}
          {section.pending && section.pending.length > 0 && (
            <div className="site-legal-pending">
              <h3>Pendiente de revisión legal</h3>
              <ul>
                {section.pending.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}

      <section id="historial" className="site-section site-legal-section">
        <h2>Historial de versiones</h2>
        <ol className="site-legal-history">
          {document.history.map((revision) => (
            <li key={revision.version}>
              <strong>v{revision.version}</strong>{' '}
              <time dateTime={revision.date}>{revision.date}</time>
              <p>{revision.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="site-cta" aria-labelledby="legal-cta">
        <div>
          <h2 id="legal-cta">¿Necesitas aclarar algo?</h2>
          <p>Los casos concretos se atienden por los canales de contacto.</p>
        </div>
        <div className="site-cta-actions">
          <Link className="button button-primary" to="/contacto">
            Contacto
          </Link>
          <Link className="button button-ghost" to="/faq">
            Preguntas frecuentes
          </Link>
        </div>
      </section>
    </div>
  );
}
