import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PublicShell } from '../components/public/PublicShell';
import {
  absoluteNewsUrl,
  buildNewsWhatsAppUrl,
  copyToClipboard,
} from '../lib/newsShare';
import {
  formatNewsDate,
  newsDateTime,
  newsScopeLabel,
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

/** Detalle público de una noticia publicada. */
export function PublicNewsDetailPage() {
  const { newsId } = useParams<{ newsId: string }>();
  const { item } = usePublicNewsItem(newsId);
  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;

  const meta = useMemo(
    () => (item ? newsMeta(item, { origin }) : null),
    // `origin` es estable durante la vida de la pestaña.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item],
  );
  usePageMeta(meta);

  if (!item) {
    return (
      <PublicShell current="noticias">
        <section className="public-hero">
          <p className="eyebrow eyebrow-dark">Noticias</p>
          <h1>Esta noticia no está disponible</h1>
          <p>
            Puede que haya vencido o que ya no esté publicada. El listado solo
            muestra noticias vigentes.
          </p>
          <a className="button button-primary" href="/noticias">
            Ver noticias publicadas
          </a>
        </section>
      </PublicShell>
    );
  }

  return (
    <PublicShell current="noticias">
      <article className="news-article">
        <header className="news-article-head">
          <p className="eyebrow eyebrow-dark">{newsScopeLabel(item.scope)}</p>
          <h1>{item.title}</h1>
          <div className="news-meta">
            <span className="news-chip news-chip-muted">{item.category}</span>
            <time dateTime={newsDateTime(item.createdAt)}>
              {formatNewsDate(item.createdAt)}
            </time>
            <span>Vigente hasta el {formatNewsDate(item.endsAt)}</span>
          </div>
        </header>

        {item.imageUrl ? (
          <img className="news-article-media" src={item.imageUrl} alt="" />
        ) : null}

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
    </PublicShell>
  );
}
