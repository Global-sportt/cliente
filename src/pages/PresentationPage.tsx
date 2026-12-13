import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { NewsSpotlight } from '../components/public/NewsSpotlight';
import { toNewsSummary } from '../public/news';
import { usePublicNews } from '../public/usePublicNews';

export function PresentationPage() {
  const { items } = usePublicNews();
  const latest = useMemo(
    () => items.slice(0, 3).map(toNewsSummary),
    [items],
  );

  return (
    <AuthLayout>
      <div className="card-heading login-heading presentation-heading">
        <p className="eyebrow eyebrow-dark">Colombia</p>
        <h2>Global Sport</h2>
        <p>Descubre, reserva y paga canchas deportivas en un solo lugar.</p>
      </div>

      <ul className="presentation-points" aria-label="Qué puedes hacer">
        <li>Encuentra sedes y horarios disponibles</li>
        <li>Reserva tu cancha en minutos</li>
        <li>Gestiona tu cuenta y tus reservas</li>
      </ul>

      <div className="presentation-actions">
        <Link className="button button-primary" to="/login">
          Iniciar sesión
        </Link>
        <Link className="button button-ghost" to="/registro">
          Crear usuario
        </Link>
      </div>

      <NewsSpotlight items={latest} limit={3} className="presentation-news" />

      <p className="presentation-links">
        <Link className="text-link" to="/noticias">
          Todas las noticias
        </Link>
        {' · '}
        <Link className="text-link" to="/convocatorias">
          Convocatorias abiertas
        </Link>
      </p>
    </AuthLayout>
  );
}