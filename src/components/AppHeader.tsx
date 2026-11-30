import { Link, NavLink, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import logo from '../assets/logo.png';

/**
 * Shared chrome for the venue operator pages. Authentication screens keep
 * their own layout.
 */
export function AppHeader() {
  const { user } = useAuth();
  const { establishmentId } = useParams();
  const displayName = user?.displayName ?? user?.email ?? '';

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link to="/" className="wordmark wordmark-dark" aria-label="Global Sport">
          <img className="wordmark-logo" src={logo} alt="" />
        </Link>
        <nav className="app-nav" aria-label="Navegación del panel">
          <NavLink
            to="/panel"
            className={({ isActive }) =>
              isActive ? 'header-link header-link-active' : 'header-link'
            }
          >
            Panel
          </NavLink>
          {establishmentId && (
            <>
              <NavLink
                to={`/panel/${establishmentId}/espacios`}
                className={({ isActive }) =>
                  isActive ? 'header-link header-link-active' : 'header-link'
                }
              >
                Espacios
              </NavLink>
              <NavLink
                to={`/panel/${establishmentId}/recaudo`}
                className={({ isActive }) =>
                  isActive ? 'header-link header-link-active' : 'header-link'
                }
              >
                Recaudo
              </NavLink>
            </>
          )}
          <Link to="/" className="header-link">
            Mi cuenta
          </Link>
        </nav>
        <div className="app-header-actions">
          {displayName && (
            <span className="header-user" title={displayName}>
              {displayName}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
