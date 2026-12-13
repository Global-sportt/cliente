import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import logo from '../../assets/logo.png';
import { LEGAL_FOOTER_LINKS } from '../../public/legal';
import { PUBLIC_NAV, publicContact, whatsappChatUrl } from '../../public/siteConfig';

/**
 * Marco común del sitio público: cabecera con navegación, contenido y pie con
 * los documentos legales versionados. Las pantallas del portal y el asistente de
 * alta de sede no usan este marco.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="site-shell">
      <a className="site-skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <SiteHeader />
      <main id="contenido" className="site-main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="wordmark wordmark-dark" aria-label="Global Sport, ir al inicio">
          <img className="wordmark-logo" src={logo} alt="" />
        </Link>

        <button
          className="site-menu-button"
          type="button"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Cerrar' : 'Menú'}
        </button>

        <nav
          id="site-nav"
          className={open ? 'site-nav site-nav-open' : 'site-nav'}
          aria-label="Navegación del sitio"
        >
          {PUBLIC_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'site-nav-link is-active' : 'site-nav-link')}
            >
              {item.label}
            </NavLink>
          ))}
          <Link className="site-nav-link site-nav-app" to="/usar-la-app">
            Usar la app
          </Link>
          <div className="site-nav-actions">
            <Link className="site-nav-link" to="/login">
              Iniciar sesión
            </Link>
            <Link className="button button-primary site-nav-cta" to="/registro">
              Crear cuenta
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  const contact = publicContact();
  const whatsapp = whatsappChatUrl();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <Link to="/" className="wordmark wordmark-dark" aria-label="Global Sport, ir al inicio">
            <img className="wordmark-logo" src={logo} alt="" />
          </Link>
          <p>Reserva, juega y disfruta tu deporte favorito en Colombia.</p>
          {contact.location && <p className="site-footer-meta">{contact.location}</p>}
        </div>

        <nav className="site-footer-column" aria-label="Producto">
          <h2>Producto</h2>
          <Link to="/como-funciona">Cómo funciona</Link>
          <Link to="/usar-la-app">Usar la app</Link>
          <Link to="/unete">Únete como sede</Link>
        </nav>

        <nav className="site-footer-column" aria-label="Ayuda">
          <h2>Ayuda</h2>
          <Link to="/faq">Preguntas frecuentes</Link>
          <Link to="/contacto">Contacto</Link>
          <Link to="/quienes-somos">Quiénes somos</Link>
        </nav>

        <nav className="site-footer-column site-footer-legal" aria-label="Legal">
          <h2>Legal</h2>
          {LEGAL_FOOTER_LINKS.map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
              <span className="site-footer-version">v{link.version}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="site-footer-base">
        <span>© {year} Global Sport</span>
        <span>Documentos legales en borrador, pendientes de revisión legal.</span>
        {(contact.email || whatsapp) && (
          <span className="site-footer-contact">
            {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                WhatsApp
                <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
              </a>
            )}
          </span>
        )}
      </div>
    </footer>
  );
}
