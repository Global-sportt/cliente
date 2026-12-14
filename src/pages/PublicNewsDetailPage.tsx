import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { newsErrorMessage } from '../api/news';
import { PublicationsShell } from '../components/public/PublicationsShell';
import {
  absoluteNewsUrl,
  buildNewsWhatsAppUrl,
  copyToClipboard,
} from '../lib/newsShare';
import {
  formatNewsDate,
  newsDateTime,
  newsScopeLabel,
  newsScopeOf,
} from '../public/news';
import { newsMeta, usePageMeta } from '../public/newsSeo';
import { usePublicNewsItem } from '../public/usePublicNews';

function paragraphs(body: string): string[] {
  return body
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function ShareRow({ newsId, title, text }: { newsId: string; title: string; text: string }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const url = absoluteNewsUrl(newsId, origin);
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    const ok = await copyToClipboard(url);
    setCopied(ok ? 'ok' : 'fail');
  };

  return (
    <div className="news-share" aria-label="Compartir noticia">
      <span className="news-share-label">Compartir</span>
      <a
        className="button button-ghost"
        href={buildNewsWhatsAppUrl(title, text, url)}
        target="_blank"
        rel="noreferrer"
      >
        WhatsApp
      </a>
      <button type="button" className="button button-ghost" onClick={() => void copy()}>
        Copiar enlace
      </button>
      {canNativeShare ? (
        <button
          type="button"
          className="button button-ghost"
          onClick={() => {
            void navigator.share({ title, url }).catch(() => undefined);
          }}
        >
          Más opciones
        </button>
      ) : null}
      {copied !== 'idle' ? (
        <span className="news-share-status" role="status">
          {copied === 'ok' ? 'Enlace copiado.' : 'No pudimos copiar el enlace.'}
        </span>
      ) : null}
    </div>
  );
}

/** Detalle público de una noticia publicada (`GET /public/news/:id`). */
export function PublicNewsDetailPage() {
  const { newsId } = useParams<{ newsId: string }>();
  const { item, isPending, isError, notFound, error, refetch } =
    usePublicNewsItem(newsId);
  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;

  const meta = useMemo(
    () => (item ? newsMeta(item, { origin }) : null),
    // `origin` es estable durante la vida de la pestaña.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item],
  );
  usePageMeta(meta);

  if (isPending) {
    return (
      <PublicationsShell current="noticias">
        <p className="news-empty" role="status">
          Cargando noticia…
        </p>
      </PublicationsShell>
    );
  }

  if (!item) {
    return (
      <PublicationsShell current="noticias">
        {isError && !notFound ? (
          <section className="public-hero">
            <p className="eyebrow eyebrow-dark">Noticias</p>
            <h1>No pudimos cargar la noticia</h1>
            <p role="alert">{newsErrorMessage(error, 'list')}</p>
            <button type="button" className="button button-ghost" onClick={refetch}>
              Reintentar
            </button>
          </section>
        ) : (
          <section className="public-hero">
            <p className="eyebrow eyebrow-dark">Noticias</p>
            <h1>Esta noticia no está disponible</h1>
            <p>
              Puede que se haya retirado o que la dirección esté mal. El listado
              solo muestra las noticias publicadas.
            </p>
            <a className="button button-primary" href="/noticias">
              Ver noticias publicadas
            </a>
          </section>
        )}
      </PublicationsShell>
    );
  }

  return (
    <PublicationsShell current="noticias">
      <article className="news-article">
        <header className="news-article-head">
          <p className="eyebrow eyebrow-dark">{newsScopeLabel(newsScopeOf(item))}</p>
          <h1>{item.title}</h1>
          <div className="news-meta">
            <time dateTime={newsDateTime(item.publishedAt)}>
              {formatNewsDate(item.publishedAt)}
            </time>
            {item.endsAt ? (
              <span>Vigente hasta el {formatNewsDate(item.endsAt)}</span>
            ) : null}
          </div>
        </header>

        <div className="news-article-body">
          {paragraphs(item.body).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>

        <ShareRow newsId={item.id} title={item.title} text={item.body} />

        <p className="news-article-back">
          <a className="text-link" href="/noticias">
            ← Volver a noticias
          </a>
        </p>
      </article>
    </PublicationsShell>
  );
}
