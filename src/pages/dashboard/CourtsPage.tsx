import { Link } from 'react-router-dom';
import { useOwnerCourts } from '../../dashboard/useOwnerCourts';

export function CourtsPage() {
  const { courts, courtsStatus, venue, venues } = useOwnerCourts();

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Mis Canchas</h2>
          <p>Estado y acceso de cada espacio deportivo.</p>
        </div>
        {venue && (
          <Link className="dash-lime dash-lime-compact" to={`/panel/${venue.id}/espacios`}>
            Gestionar espacios
          </Link>
        )}
      </header>
      {venues.length > 1 && (
        <ul className="dash-venue-list">
          {venues.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <Link to={`/panel/${item.id}/espacios`}>Abrir sede</Link>
            </li>
          ))}
        </ul>
      )}
      <div className="dash-courts dash-courts-page">
        {courtsStatus === 'loading' && <p className="dash-empty">Cargando canchas…</p>}
        {courtsStatus === 'error' && <p className="dash-empty">No pudimos cargar las canchas.</p>}
        {courtsStatus === 'ready' && courts.length === 0 && (
          <p className="dash-empty">Todavía no tienes canchas registradas.</p>
        )}
        {courtsStatus === 'ready' && courts.map((court) => {
          const body = (
            <>
              <img src={court.image} alt="" />
              <div>
                <h3>{court.name}</h3>
                <span className={court.status === 'active' ? 'dash-pill dash-pill-ok' : 'dash-pill'}>
                  {court.status === 'active' ? 'Activa' : 'Inactiva'}
                </span>
              </div>
            </>
          );
          return court.href ? (
            <Link className="dash-court" key={court.id} to={court.href}>
              {body}
            </Link>
          ) : (
            <article className="dash-court" key={court.id}>
              {body}
            </article>
          );
        })}
      </div>
    </section>
  );
}
