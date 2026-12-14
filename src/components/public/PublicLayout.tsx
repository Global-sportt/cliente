import type { ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { PublicShell } from './PublicShell';

/** Envoltorio de todas las rutas públicas: cabecera, contenido y pie. */
export function PublicLayout() {
  return (
    <PublicShell>
      <Outlet />
    </PublicShell>
  );
}

/** Enlace de sección reutilizable en las páginas públicas. */
export function PublicLink({
  to,
  children,
  variant = 'text',
}: {
  to: string;
  children: ReactNode;
  variant?: 'text' | 'primary' | 'ghost';
}) {
  const className =
    variant === 'primary'
      ? 'button button-primary'
      : variant === 'ghost'
        ? 'button button-ghost'
        : 'site-link';
  return (
    <Link className={className} to={to}>
      {children}
    </Link>
  );
}
