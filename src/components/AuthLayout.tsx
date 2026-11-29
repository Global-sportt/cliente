import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import hero from '../assets/hero.jpg';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <Link to="/login" className="auth-brand">
        <img
          src={hero}
          alt="Global Sport. Reserva, juega y disfruta tu deporte favorito."
        />
      </Link>

      <main className="auth-main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
