import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GeoHeader } from './GeoHeader';

/** Marco común de las páginas públicas del catálogo. */
export function GeoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="geo-shell">
      <GeoHeader />
      <main className="geo-main">{children}</main>
      <footer className="geo-footer">
        <p>Global Sport · Reserva canchas deportivas en Colombia.</p>
        <nav aria-label="Enlaces del catálogo">
          <Link to="/sedes">Sedes</Link>
          <Link to="/mapa-del-sitio">Mapa del sitio</Link>
          <a href="/usar-la-app">Usar la app</a>
        </nav>
      </footer>
    </div>
  );
}
