import { Link } from 'react-router-dom';
import logo from '../../assets/logo.png';

/** Cabecera pública del catálogo, sin sesión ni panel. */
export function GeoHeader() {
  return (
    <header className="geo-header">
      <div className="geo-header-inner">
        <Link to="/" className="wordmark wordmark-dark" aria-label="Global Sport">
          <img className="wordmark-logo" src={logo} alt="Global Sport" />
        </Link>
        <nav className="geo-header-nav" aria-label="Catálogo público">
          <Link to="/sedes">Sedes</Link>
          <Link to="/mapa-del-sitio">Mapa del sitio</Link>
          <a href="/usar-la-app">Usar la app</a>
        </nav>
      </div>
    </header>
  );
}
