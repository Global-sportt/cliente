import { Outlet } from 'react-router-dom';
import { AppHeader } from './AppHeader';

/** Marco de las pantallas de eventos del jugador (vitrina y detalle). */
export function EventosLayout() {
  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
