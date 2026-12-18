import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import logo from '../../assets/logo.png';
import { useAuth } from '../../auth/AuthProvider';
import { useMasterAccess } from '../../dashboard/useMasterAccess';
import { useActiveEstablishmentId, resolveActiveEstablishmentId } from '../../dashboard/activeVenue';
import { useOwnerCourts } from '../../dashboard/useOwnerCourts';
import { LEGACY_SHIFT_PATHS, PANEL_ACCESS, PANEL_SECTIONS, SHIFT_VIEWS, sectionVisible } from '../../auth/panelAccess';
import { useCapabilities } from '../../auth/useCapabilities';
import { usePermissions } from '../../auth/usePermissions';
import { routesPreviewOpen } from '../../auth/routePreview';
import { ExpiredPlanBanner } from './ExpiredPlanBanner';

function initials(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

const shiftLinks = [PANEL_ACCESS['/panel/operacion'], SHIFT_VIEWS.history];

function ShiftMenu({ onNavigate }: { onNavigate: () => void }) {
  const { pathname } = useLocation();
  const inside = shiftLinks.some(link => link.path === pathname)
    || LEGACY_SHIFT_PATHS.some(path => path === pathname);
  const [expanded, setExpanded] = useState(inside);
  useEffect(() => {
    if (inside) setExpanded(true);
  }, [inside, pathname]);

  return (
    <div className="dash-shifts">
      <button
        type="button"
        className="dash-link"
        aria-expanded={expanded}
        aria-controls="shift-links"
        onClick={() => setExpanded(open => !open)}
      >
        <NavIcon name="shift" />
        Turnos
        <NavIcon name="chevron" />
      </button>
      <div id="shift-links" hidden={!expanded}>
        {shiftLinks.map(link => (
          <NavLink
            key={link.path}
            to={link.path}
            className={({ isActive }) => isActive ? 'dash-link is-active' : 'dash-link'}
            onClick={onNavigate}
          >
            {link.label}
          </NavLink>
        ))}
      </div>
    </div>
  );
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { isMaster } = useMasterAccess();
  const { venues } = useOwnerCourts();
  const pickedVenueId = useActiveEstablishmentId();
  const establishmentId = resolveActiveEstablishmentId(pickedVenueId, venues);
  const permissions = usePermissions(establishmentId ?? undefined);
  const capabilities = useCapabilities(establishmentId ?? undefined);
  const accessReady = !permissions.isLoading && !permissions.error && !capabilities.isLoading;
  const access = {
    requirePermission: permissions.requirePermission,
    hasCapability: capabilities.hasCapability,
  };
  const canOpenSettings = accessReady && sectionVisible(PANEL_ACCESS['/panel/configuracion'], access);
  const activeVenue = venues.find(venue => venue.id === establishmentId);
  // Un dueño puede consultar el equipo sin permiso para editar la sede.
  const showSettingsFallback = !canOpenSettings && activeVenue?.groups.includes('owner');
  const visibleNav = PANEL_SECTIONS.filter(
    (item) =>
      accessReady &&
      (!item.inSettings || showSettingsFallback) &&
      sectionVisible(item, access),
  );
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const topRef = useRef<HTMLElement>(null);
  const sideRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(max-width: 839px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(max-width: 839px)');
    const onChange = () => setIsMobile(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!isMobile || !navOpen) return;
    const first = sideRef.current?.querySelector<HTMLElement>('a, button');
    first?.focus();
  }, [isMobile, navOpen]);

  const closeNav = () => {
    setNavOpen(false);
    if (isMobile) menuButtonRef.current?.focus();
  };

  const displayName = user?.displayName?.trim() || user?.email?.split('@')[0] || 'Propietario';
  const mark = initials(displayName, user?.email ?? '');

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!topRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const signOut = async () => {
    setLeaving(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLeaving(false);
    }
  };

  const previewRoutes = routesPreviewOpen();

  return (
    <div className={`dash${navOpen ? ' dash-nav-open' : ''}`}>
      <aside
        ref={sideRef}
        className="dash-side"
        inert={isMobile && !navOpen ? true : undefined}
      >
        <NavLink to="/panel" className="dash-logo" aria-label="Global Sport" onClick={() => setNavOpen(false)}>
          <img src={logo} alt="" />
        </NavLink>
        <nav className="dash-nav" aria-label="Panel del propietario">
          {visibleNav.map((item) => item.path === '/panel/operacion' ? (
            <ShiftMenu key={item.path} onNavigate={() => setNavOpen(false)} />
          ) : (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end ?? false}
              className={({ isActive }) => (isActive ? 'dash-link is-active' : 'dash-link')}
              onClick={() => setNavOpen(false)}
            >
              <NavIcon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
          {isMaster && (
            <>
              <NavLink
                to="/panel/admin/planes"
                className={({ isActive }) => (isActive ? 'dash-link is-active' : 'dash-link')}
                onClick={() => setNavOpen(false)}
              >
                <NavIcon name="plan" />
                Planes
              </NavLink>
              <NavLink
                to="/panel/contrasenas"
                className={({ isActive }) => (isActive ? 'dash-link is-active' : 'dash-link')}
                onClick={() => setNavOpen(false)}
              >
                <NavIcon name="key" />
                Contraseñas
              </NavLink>
            </>
          )}
        </nav>
        <button className="dash-link dash-logout" type="button" onClick={() => void signOut()} disabled={leaving}>
          <NavIcon name="logout" />
          {leaving ? 'Cerrando…' : 'Cerrar sesión'}
        </button>
      </aside>

      <div className="dash-body">
        {previewRoutes && (
          <div className="dash-route-preview-banner" role="status">
            Vista previa temporal: sin login ni comprobación de sede. Desactivar con{' '}
            <code>VITE_ROUTES_UNPROTECTED=0</code> en <code>.env.local</code>.
          </div>
        )}
        <header className="dash-top" ref={topRef}>
          <button
            ref={menuButtonRef}
            className="dash-menu-button"
            type="button"
            aria-label="Abrir menú"
            aria-expanded={navOpen}
            onClick={() => (navOpen ? closeNav() : setNavOpen(true))}
          >
            <NavIcon name="menu" />
          </button>
          <div className="dash-welcome">
            <h1>Bienvenido, {displayName}</h1>
            <p>
              Gestiona tus establecimientos, crea promociones y mantén
              informados a tus clientes.
            </p>
          </div>
          <div className="dash-top-actions">
            <NavLink
              to="/panel/notificaciones"
              className="dash-bell"
              aria-label="Notificaciones"
              title="Notificaciones"
            >
              <NavIcon name="bell" />
            </NavLink>
            <div className="dash-pop">
              <button
                className="dash-user"
                type="button"
                aria-expanded={menuOpen}
                onClick={() => {
                  setMenuOpen((open) => !open);
                }}
              >
                <span className="dash-avatar" aria-hidden="true">{mark}</span>
                <span className="dash-user-name">{displayName}</span>
                <NavIcon name="chevron" />
              </button>
              {menuOpen && (
                <div className="dash-popover dash-popover-user" role="menu">
                  <NavLink to="/panel/notificaciones" role="menuitem" onClick={() => setMenuOpen(false)}>
                    Notificaciones
                  </NavLink>
                  {canOpenSettings && (
                    <NavLink to="/panel/configuracion" role="menuitem" onClick={() => setMenuOpen(false)}>
                      Configuración
                    </NavLink>
                  )}
                  <NavLink to="/cuenta" role="menuitem" onClick={() => setMenuOpen(false)}>
                    Mi cuenta
                  </NavLink>
                  <button type="button" role="menuitem" onClick={() => void signOut()}>
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="dash-main">
          <ExpiredPlanBanner establishmentId={establishmentId} />
          <Outlet />
        </main>
      </div>
      {navOpen && <button className="dash-scrim" type="button" aria-label="Cerrar menú" onClick={closeNav} />}
    </div>
  );
}

function NavIcon({ name }: { name: string }) {
  const common = {
    viewBox: '0 0 24 24',
    width: 18,
    height: 18,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (name === 'home') {
    return (
      <svg {...common}>
        <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" />
      </svg>
    );
  }
  if (name === 'courts') {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M12 4v16M3 12h18" />
      </svg>
    );
  }
  if (name === 'trophy') {
    return (
      <svg {...common}>
        <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
        <path d="M8 5H5.5v1.5A3.5 3.5 0 0 0 9 10M16 5h2.5v1.5A3.5 3.5 0 0 1 15 10" />
        <path d="M12 13v4M8.5 20h7M10 17h4" />
      </svg>
    );
  }
  if (name === 'calendar') {
    return (
      <svg {...common}>
        <rect x="3.5" y="5" width="17" height="15" rx="2" />
        <path d="M8 3.5v3M16 3.5v3M3.5 9.5h17" />
      </svg>
    );
  }
  if (name === 'shift') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </svg>
    );
  }
  if (name === 'team') {
    return (
      <svg {...common}>
        <circle cx="9" cy="8.5" r="3" />
        <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
        <path d="M16 6.5a2.8 2.8 0 0 1 0 5.4M17.5 14.5c1.8.5 3 2.1 3 4.5" />
      </svg>
    );
  }
  if (name === 'credits') {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="14" rx="2" />
        <path d="M3 10h18" />
        <path d="M7 15h4" />
      </svg>
    );
  }
  if (name === 'wallet') {
    return (
      <svg {...common}>
        <rect x="3" y="6.5" width="18" height="12.5" rx="2.5" />
        <path d="M3 10.5h18" />
        <circle cx="16.5" cy="14.5" r="1.2" />
      </svg>
    );
  }
  if (name === 'chart') {
    return (
      <svg {...common}>
        <path d="M4 19V5M4 19h16" />
        <path d="m7 14 4-4 3 2 5-6" />
      </svg>
    );
  }
  if (name === 'plan') {
    return (
      <svg {...common}>
        <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
        <path d="M3 10h18" />
        <path d="M7 15h4" />
        <circle cx="16.5" cy="15" r="1.4" />
      </svg>
    );
  }
  if (name === 'settings') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3.5v2.2M12 18.3v2.2M4.8 6.2l1.6 1.6M17.6 16.2l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.8 17.8l1.6-1.6M17.6 7.8l1.6-1.6" />
      </svg>
    );
  }
  if (name === 'key') {
    return (
      <svg {...common}>
        <circle cx="8" cy="14" r="3.2" />
        <path d="M11 14h9l-2 2M16 14l2-2" />
      </svg>
    );
  }
  if (name === 'chat') {
    return (
      <svg {...common}>
        <path d="M4 5.5h16v10H9l-4 3v-3H4Z" />
        <path d="M8 9h8M8 12.5h5" />
      </svg>
    );
  }
  if (name === 'bell') {
    return (
      <svg {...common}>
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2H4.5L6 16Z" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </svg>
    );
  }
  if (name === 'chevron') {
    return (
      <svg {...common} width="14" height="14">
        <path d="m5 8 5 5 5-5" />
      </svg>
    );
  }
  if (name === 'store') {
    return (
      <svg {...common}>
        <path d="M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9Z" />
        <path d="M3.5 10 5 5h14l1.5 5" />
        <path d="M9.5 20v-5h5v5" />
      </svg>
    );
  }
  if (name === 'news') {
    return (
      <svg {...common}>
        <path d="M4 10v4a1 1 0 0 0 1 1h3l7 4V5L8 9H5a1 1 0 0 0-1 1Z" />
        <path d="M18 9a4 4 0 0 1 0 6" />
        <path d="M7 15v4a1 1 0 0 0 1 1h1" />
      </svg>
    );
  }
  if (name === 'tag') {
    return (
      <svg {...common}>
        <path d="M4 11.6V5a1 1 0 0 1 1-1h6.6a1 1 0 0 1 .7.3l7 7a1 1 0 0 1 0 1.4l-5.6 5.6a1 1 0 0 1-1.4 0l-7-7a1 1 0 0 1-.3-.7Z" />
        <circle cx="8.5" cy="8.5" r="1.2" />
      </svg>
    );
  }
  if (name === 'ticket') {
    return (
      <svg {...common}>
        <path d="M3.5 9.5V6.8a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v2.7a2.5 2.5 0 0 0 0 5v2.7a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-2.7a2.5 2.5 0 0 0 0-5Z" />
        <path d="M14 6.5v11" strokeDasharray="2.5 2.5" />
      </svg>
    );
  }
  if (name === 'logout') {
    return (
      <svg {...common}>
        <path d="M9 6H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
        <path d="m14 16 4-4-4-4M9 12h9" />
      </svg>
    );
  }
  if (name === 'menu') {
    return (
      <svg {...common}>
        <path d="M4 7h16M4 12h16M4 17h16" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M10 7H5v12h12v-5" />
      <path d="M14 5h5v5M10 14 19 5" />
    </svg>
  );
}
