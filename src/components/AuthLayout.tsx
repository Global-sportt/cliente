import type { ReactNode } from 'react';
import hero from '../assets/hero.jpg';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <img
        className="auth-visual"
        src={hero}
        alt="Global Sport. Reserva, juega y disfruta tu deporte favorito."
      />
      <svg className="auth-swoosh" viewBox="0 0 640 280" aria-hidden="true">
        <path
          d="M660 250C430 250 300 120 40 70"
          fill="none"
          stroke="#082B55"
          strokeWidth="46"
          strokeLinecap="round"
        />
        <path
          d="M660 198C450 214 330 90 20 28"
          fill="none"
          stroke="#B7F23A"
          strokeWidth="36"
          strokeLinecap="round"
        />
      </svg>
      <main className="auth-main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
