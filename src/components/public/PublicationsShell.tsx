import { useAuth } from '../../auth/AuthProvider';
import type { ReactNode } from 'react';

/** Cabecera y pie del portal público de publicaciones (noticias). */
export function PublicationsShell({
  children,
  current,
}: {
  children: ReactNode;
  current?: 'noticias' | 'convocatorias';
}) {
  const { status } = useAuth();
  const session = status === 'authenticated';

  return (
    <div className="public-shell">
      <header className="public-header">
        <a className="public-wordmark" href="/" aria-label="Global Sport, inicio">
          Global Sport
        </a>
        <nav className="public-nav" aria-label="Publicaciones">
          <a
            className="header-link"
            href="/noticias"
            aria-current={current === 'noticias' ? 'page' : undefined}
          >
            Noticias
          </a>
          <a
            className="header-link"
            href="/convocatorias"
            aria-current={current === 'convocatorias' ? 'page' : undefined}
          >
            Convocatorias
          </a>
          <a className="header-link" href={session ? '/panel' : '/login'}>
            {session ? 'Panel' : 'Iniciar sesión'}
          </a>
        </nav>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-footer">
        <span>Global Sport · Reservas deportivas</span>
        <a className="text-link" href="/">
          Volver al inicio
        </a>
      </footer>
    </div>
  );
}
