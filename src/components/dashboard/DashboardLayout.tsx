import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CalendarDays,
  ChevronDown,
  Clock,
  CreditCard,
  ExternalLink,
  Home,
  KeyRound,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Newspaper,
  Settings,
  Store,
  Tag,
  Ticket,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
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
                to="/panel/admin/establecimientos"
                className={({ isActive }) => (isActive ? 'dash-link is-active' : 'dash-link')}
                onClick={() => setNavOpen(false)}
              >
                <NavIcon name="store" />
                Mis establecimientos
              </NavLink>
              <NavLink
                to="/panel/admin/planes"
                className={({ isActive }) => (isActive ? 'dash-link is-active' : 'dash-link')}
                onClick={() => setNavOpen(false)}
              >
                <NavIcon name="plan" />
                Planes
              </NavLink>
              <NavLink
                to="/panel/admin/marketing"
                className={({ isActive }) => (isActive ? 'dash-link is-active' : 'dash-link')}
                onClick={() => setNavOpen(false)}
              >
                <NavIcon name="marketing" />
                Marketing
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

const NAV_ICONS: Record<string, LucideIcon> = {
  home: Home,
  courts: LayoutGrid,
  trophy: Trophy,
  calendar: CalendarDays,
  shift: Clock,
  team: Users,
  credits: CreditCard,
  wallet: Wallet,
  chart: BarChart3,
  plan: CreditCard,
  marketing: Megaphone,
  settings: Settings,
  key: KeyRound,
  chat: MessageSquare,
  bell: Bell,
  chevron: ChevronDown,
  store: Store,
  news: Newspaper,
  tag: Tag,
  ticket: Ticket,
  logout: LogOut,
  menu: Menu,
};

function NavIcon({ name }: { name: string }) {
  const Icon = NAV_ICONS[name] ?? ExternalLink;
  return (
    <Icon
      size={name === 'chevron' ? 14 : 18}
      strokeWidth={1.8}
      aria-hidden="true"
      focusable="false"
    />
  );
}
