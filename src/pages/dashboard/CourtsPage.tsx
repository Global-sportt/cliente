import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SpaceImage } from '../../components/SpaceImage';
import { CourtForm } from '../../components/dashboard/CourtForm';
import { useOwnerCourts } from '../../dashboard/useOwnerCourts';
import { sportCoverPath } from '../../lib/spaceCovers';

export function CourtsPage() {
  const { courts, courtsStatus, venue, venues } = useOwnerCourts();
  const [creating, setCreating] = useState(false);
  const [targetVenueId, setTargetVenueId] = useState('');

  const openCreate = () => {
    setTargetVenueId((current) => current || venue?.id || venues[0]?.id || '');
    setCreating(true);
  };

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Mis Canchas</h2>
          <p>Estado y acceso de cada espacio deportivo.</p>
        </div>
        <div className="dash-page-actions">
          {venues.length > 0 && (
            <button
              type="button"
              className="dash-lime dash-lime-compact"
              onClick={openCreate}
            >
              Nueva cancha
            </button>
          )}
          {venue && (
            <Link className="dash-lime dash-lime-compact" to={`/panel/${venue.id}/espacios`}>
              Gestionar espacios
            </Link>
          )}
        </div>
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
              <SpaceImage
                src={court.image}
                fallback={sportCoverPath(court.sport)}
                alt=""
              />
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
      {creating && targetVenueId && (
        <div className="dash-modal" role="dialog" aria-label="Nueva cancha">
          <div className="dash-modal-card court-modal-card">
            {venues.length > 1 && (
              <label className="dash-field">
                Sede
                <select
                  value={targetVenueId}
                  onChange={(event) => setTargetVenueId(event.target.value)}
                >
                  {venues.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <CourtForm
              key={targetVenueId}
              establishmentId={targetVenueId}
              currency="COP"
              space={null}
              onClose={() => setCreating(false)}
              onSaved={() => setCreating(false)}
            />
          </div>
        </div>
      )}
    </section>
  );
}
