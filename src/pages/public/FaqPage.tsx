import { useEffect, useMemo, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import {
  FAQ_ITEMS,
  FAQ_TOPICS,
  filterFaqItems,
  normalizeFaqText,
  type FaqTopic,
} from '../../public/faq';
import { usePageMeta } from '../../public/pageMeta';

/**
 * Preguntas frecuentes (`/faq`).
 *
 * El filtro combina texto libre y tema. Cada pregunta tiene ancla propia
 * (`#llave-que-es`) y cada tema una sección con id (`#tema-tarjeta`). Si alguien
 * abre un ancla directa, se limpian los filtros para que el destino exista.
 */
export function FaqPage() {
  const { hash } = useLocation();
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<FaqTopic | null>(null);

  usePageMeta({
    title: 'Preguntas frecuentes · Global Sport',
    description:
      'Dudas sobre la llave de transferencias, el pago con tarjeta, los recordatorios, las cancelaciones y el enlace de pago de una reserva.',
    path: '/faq',
  });

  useEffect(() => {
    const id = hash.replace(/^#/, '');
    if (!id) return;

    const anchorExists =
      FAQ_ITEMS.some((item) => item.id === id) ||
      FAQ_TOPICS.some((info) => `tema-${info.id}` === id);
    if (!anchorExists) return;

    setQuery('');
    setTopic(null);
  }, [hash]);

  const results = useMemo(
    () => filterFaqItems(FAQ_ITEMS, { query, topic }),
    [query, topic],
  );

  const grouped = useMemo(
    () =>
      FAQ_TOPICS.map((info) => ({
        info,
        items: results.filter((item) => item.topic === info.id),
      })).filter((group) => group.items.length > 0),
    [results],
  );

  const filtering = normalizeFaqText(query.trim()).length > 0 || topic !== null;

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Preguntas frecuentes</p>
        <h1>Dudas antes de reservar o de abrir tu sede</h1>
        <p className="site-section-lede">
          Cinco temas que explican el funcionamiento: llave de transferencias, pago con tarjeta,
          recordatorios, cancelación y enlace de pago.
        </p>
      </header>

      <section className="site-faq-filters" aria-labelledby="filtros-titulo">
        <h2 id="filtros-titulo" className="visually-hidden">
          Filtrar preguntas
        </h2>
        <div className="field">
          <label htmlFor="faq-busqueda">Buscar en las preguntas</label>
          <div className="field-control">
            <input
              id="faq-busqueda"
              type="search"
              value={query}
              placeholder="llave, tarjeta, recordatorio…"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        <div className="site-chips" role="group" aria-label="Filtrar por tema">
          <button
            type="button"
            className={`site-chip${topic === null ? ' is-active' : ''}`}
            aria-pressed={topic === null}
            onClick={() => setTopic(null)}
          >
            Todos los temas
          </button>
          {FAQ_TOPICS.map((info) => (
            <button
              key={info.id}
              type="button"
              className={`site-chip${topic === info.id ? ' is-active' : ''}`}
              aria-pressed={topic === info.id}
              onClick={() => setTopic(topic === info.id ? null : info.id)}
            >
              {info.label}
            </button>
          ))}
        </div>

        <p className="site-faq-count" role="status">
          {results.length === 1
            ? '1 pregunta encontrada'
            : `${results.length} preguntas encontradas`}
          {filtering && (
            <button
              type="button"
              className="site-link site-faq-clear"
              onClick={() => {
                setQuery('');
                setTopic(null);
              }}
            >
              Limpiar filtros
            </button>
          )}
        </p>
      </section>

      {grouped.length === 0 ? (
        <section className="site-notice" aria-labelledby="faq-vacio">
          <h2 id="faq-vacio">No encontramos preguntas con ese filtro</h2>
          <p>Prueba con otra palabra o revisa todos los temas.</p>
          <div className="site-inline-actions">
            <button
              type="button"
              className="button button-ghost"
              onClick={() => {
                setQuery('');
                setTopic(null);
              }}
            >
              Ver todas las preguntas
            </button>
            <Link className="button button-primary" to="/contacto">
              Escribir al equipo
            </Link>
          </div>
        </section>
      ) : (
        grouped.map(({ info, items }) => (
          <section
            key={info.id}
            id={`tema-${info.id}`}
            className="site-section site-faq-group"
            aria-labelledby={`tema-${info.id}-titulo`}
          >
            <h2 id={`tema-${info.id}-titulo`}>{info.label}</h2>
            <p className="site-faq-hint">{info.hint}</p>

            {items.map((item) => (
              <article key={item.id} id={item.id} className="site-faq-item">
                <h3>
                  {item.question}{' '}
                  <a
                    className="site-faq-anchor"
                    href={`#${item.id}`}
                    aria-label={`Enlace a la pregunta: ${item.question}`}
                  >
                    #
                  </a>
                </h3>
                {item.answer.map((paragraph, index) => (
                  <p key={`${item.id}-${index}`}>{paragraph}</p>
                ))}
              </article>
            ))}
          </section>
        ))
      )}

      <section className="site-cta" aria-labelledby="faq-cta">
        <div>
          <h2 id="faq-cta">¿Te queda otra duda?</h2>
          <p>Escríbenos por los canales de contacto o revisa los documentos legales.</p>
        </div>
        <div className="site-cta-actions">
          <Link className="button button-primary" to="/contacto">
            Contacto
          </Link>
          <Link className="button button-ghost" to="/cancelaciones">
            Cancelaciones y reembolsos
          </Link>
        </div>
      </section>
    </div>
  );
}
