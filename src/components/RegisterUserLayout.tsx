import type { ReactNode } from 'react';
import hero from '../assets/hero.jpg';
import logo from '../assets/logo.png';

type RegisterUserLayoutProps = {
  children: ReactNode;
  title?: string;
  subtitle?: string;
};

export function RegisterUserLayout({
  children,
  title = 'Crear usuario',
  subtitle = 'Registra un nuevo usuario en la plataforma',
}: RegisterUserLayoutProps) {
  return (
    <div className="register-user-shell">
      <div className="register-user-page-bg" aria-hidden="true">
        <div className="register-user-page-mesh">
          <span className="mesh-orb mesh-orb-1" />
          <span className="mesh-orb mesh-orb-2" />
          <span className="mesh-orb mesh-orb-3" />
          <span className="mesh-orb mesh-orb-4" />
        </div>
        <div className="register-user-page-beams" />
        <div className="register-user-page-grid" />
        <div className="register-user-page-shimmer" />
        <svg
          className="register-user-page-swoosh register-user-page-swoosh--br"
          viewBox="0 0 640 280"
          aria-hidden="true"
        >
          <path
            d="M660 250C430 250 300 120 40 70"
            fill="none"
            stroke="#0d4a8f"
            strokeWidth="46"
            strokeLinecap="round"
          />
          <path
            d="M660 198C450 214 330 90 20 28"
            fill="none"
            stroke="#9ae600"
            strokeWidth="36"
            strokeLinecap="round"
          />
        </svg>
        <svg
          className="register-user-page-swoosh register-user-page-swoosh--tl"
          viewBox="0 0 640 280"
          aria-hidden="true"
        >
          <path
            d="M-20 250C210 250 340 120 600 70"
            fill="none"
            stroke="#0d4a8f"
            strokeWidth="38"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M-20 198C190 214 310 90 620 28"
            fill="none"
            stroke="#9ae600"
            strokeWidth="28"
            strokeLinecap="round"
            opacity="0.45"
          />
        </svg>
      </div>

      <main className="register-user-main">
        <div className="register-user-card">
          <div className="register-user-form-pane">
            <header className="register-user-card-head">
              <img className="register-user-card-logo" src={logo} alt="Global Sport" />
              <div className="register-user-card-head-copy">
                <h1>{title}</h1>
                <p>{subtitle}</p>
              </div>
            </header>
            {children}
          </div>

          <aside className="register-user-aside" aria-label="Beneficios de Global Sport">
            <div className="register-user-aside-visual">
              <img
                className="register-user-aside-photo"
                src={hero}
                alt=""
                aria-hidden="true"
              />
              <div className="register-user-aside-visual-shade" aria-hidden="true" />
            </div>

            <div className="register-user-aside-body">
              <div className="register-user-aside-motion" aria-hidden="true">
                <div className="register-user-orbit">
                  <span className="register-user-orbit-glow" />
                  <span className="register-user-orbit-floor" />
                  <span className="orb orb-basketball">
                    <BasketballBall />
                    <span className="orb-shadow" />
                  </span>
                  <span className="orb orb-soccer">
                    <SoccerBall />
                    <span className="orb-shadow" />
                  </span>
                  <span className="orb orb-tennis">
                    <TennisBall />
                    <span className="orb-shadow" />
                  </span>
                </div>
              </div>
              <p className="register-user-aside-lede">
                Gestiona tu establecimiento con{' '}
                <strong>Global Sport</strong>
              </p>
              <ol className="register-user-benefits">
                <li>
                  <span className="benefit-icon benefit-icon--calendar" aria-hidden="true">
                    <CalendarGlyph />
                  </span>
                  <div>
                    <strong>Administra tus reservas</strong>
                    <p>Controla la disponibilidad de tus canchas.</p>
                  </div>
                </li>
                <li>
                  <span className="benefit-icon benefit-icon--news" aria-hidden="true">
                    <MegaphoneGlyph />
                  </span>
                  <div>
                    <strong>Comparte noticias y promociones</strong>
                    <p>Mantén informados a tus clientes.</p>
                  </div>
                </li>
                <li>
                  <span className="benefit-icon benefit-icon--promo" aria-hidden="true">
                    <TagGlyph />
                  </span>
                  <div>
                    <strong>Crea códigos promocionales</strong>
                    <p>Atrae más usuarios y haz crecer tu negocio.</p>
                  </div>
                </li>
              </ol>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function BasketballBall() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <radialGradient id="register-bball" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#ffc08a" />
          <stop offset="55%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#c2410c" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#register-bball)" />
      <g stroke="#3b2414" strokeWidth="1.15" fill="none" strokeLinecap="round">
        <path d="M16 2v28" />
        <path d="M2 16h28" />
        <path d="M6 6c3.2 3.2 3.2 16.8 0 20" />
        <path d="M26 6c-3.2 3.2-3.2 16.8 0 20" />
        <path d="M6 26c3.2-3.2 10-3.2 10 0s6.8 3.2 10 0" opacity="0.5" />
      </g>
    </svg>
  );
}

function SoccerBall() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <radialGradient id="register-soccer" cx="30%" cy="26%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#dce4ed" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#register-soccer)" />
      <path
        fill="#1e293b"
        d="M16 5.2 18.4 9h4.8l-1.2 4.2 3.8 2.8-4.6.6L16 20.6l-5.4 3-4.6-.6 3.8-2.8L9.8 9h4.8L16 5.2Z"
      />
      <path
        fill="none"
        stroke="#334155"
        strokeWidth="1"
        d="M16 5.2 18.4 9h4.8l-1.2 4.2M16 5.2 13.6 9H8.8l1.2 4.2M9.8 13.2l3.8 2.8 2.8 4.6M22.2 13.2l-3.8 2.8-2.8 4.6"
      />
      <path
        fill="#1e293b"
        d="M6.5 11.2a10 10 0 0 0-.9 4.8M25.5 11.2a10 10 0 0 1 .9 4.8M8 23.2a10 10 0 0 0 5.5 3.2M24 23.2a10 10 0 0 1-5.5 3.2"
        opacity="0.35"
      />
    </svg>
  );
}

function TennisBall() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <radialGradient id="register-tennis" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#f4ffab" />
          <stop offset="50%" stopColor="#c8f135" />
          <stop offset="100%" stopColor="#84cc16" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#register-tennis)" />
      <path
        d="M9 3.5C6 10 6 22 9 28.5M23 3.5c3 6.5 3 18.5 0 25"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CalendarGlyph() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="benefit-cal-body" x1="8" y1="10" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e8f2fc" />
          <stop offset="100%" stopColor="#c5dcf5" />
        </linearGradient>
        <linearGradient id="benefit-cal-bar" x1="10" y1="12" x2="38" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0a3d6e" />
          <stop offset="100%" stopColor="#087cc1" />
        </linearGradient>
      </defs>
      <rect x="8" y="12" width="32" height="30" rx="6" fill="url(#benefit-cal-body)" />
      <path fill="url(#benefit-cal-bar)" d="M8 16a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v4H8v-4Z" />
      <rect x="15" y="9" width="4" height="7" rx="2" fill="#064a82" />
      <rect x="29" y="9" width="4" height="7" rx="2" fill="#064a82" />
      <circle cx="17" cy="28" r="2.5" fill="#94b8da" />
      <circle cx="24" cy="28" r="2.5" fill="#94b8da" />
      <circle cx="31" cy="28" r="2.5" fill="#94b8da" />
      <circle cx="17" cy="35" r="2.5" fill="#94b8da" />
      <circle cx="31" cy="35" r="2.5" fill="#94b8da" />
      <rect x="21" y="32" width="6" height="6" rx="3" fill="#76d900" />
      <path
        d="m23.2 35.2 1.4 1.4 2.8-2.8"
        fill="none"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MegaphoneGlyph() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="benefit-mega" x1="6" y1="14" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0c4a8f" />
          <stop offset="100%" stopColor="#087cc1" />
        </linearGradient>
        <linearGradient id="benefit-mega-accent" x1="28" y1="10" x2="44" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#b7f23a" />
          <stop offset="100%" stopColor="#76d900" />
        </linearGradient>
      </defs>
      <path
        fill="url(#benefit-mega)"
        d="M8 20v8l18 7.5V12.5L8 20Zm18-4.2 10.8-4.2a2.2 2.2 0 0 1 2.2 2.2v15.4a2.2 2.2 0 0 1-3.1 2l-9.9-4V15.8Z"
      />
      <path fill="#064a82" d="M10 28.5c-1.4 1.2-2.2 2.8-2.2 4.5h3.2c0-1 .4-1.9 1.1-2.6l-2.1-1.9Z" />
      <path
        fill="none"
        stroke="url(#benefit-mega-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
        d="M36 18c2.8 2.2 4.5 5.2 4.5 8s-1.7 5.8-4.5 8"
      />
      <path
        fill="none"
        stroke="url(#benefit-mega-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.75"
        d="M39 14c4 3.2 6.5 7.6 6.5 12s-2.5 8.8-6.5 12"
      />
    </svg>
  );
}

function TagGlyph() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="benefit-tag" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0a3d6e" />
          <stop offset="100%" stopColor="#0c5c94" />
        </linearGradient>
        <linearGradient id="benefit-tag-fold" x1="8" y1="8" x2="18" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffc46b" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <path
        fill="url(#benefit-tag)"
        d="M10 10h12.8l15.2 15.2-12.8 12.8L10 22.8V10Z"
      />
      <path fill="url(#benefit-tag-fold)" d="M10 10h12.8L10 22.8V10Z" />
      <circle cx="17.5" cy="17.5" r="3.2" fill="#b7f23a" />
      <path
        d="M15.6 17.5h3.8M17.5 15.6v3.8"
        stroke="#064a82"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        fill="none"
        stroke="#7dd3fc"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="1.5 3"
        d="M28 22 36 30"
        opacity="0.9"
      />
      <text
        x="27"
        y="38"
        fill="#76d900"
        fontSize="9"
        fontWeight="800"
        fontFamily="Inter, system-ui, sans-serif"
      >
        %
      </text>
    </svg>
  );
}