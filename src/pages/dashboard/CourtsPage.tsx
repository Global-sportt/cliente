import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ApiError, shouldRetry } from '../../api/client';
import {
  establishmentKeys,
  fetchEstablishment,
  fetchPublicEstablishment,
} from '../../api/establishments';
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

  // La moneda es de la sede elegida, no necesariamente la activa: se consulta
  // su ficha antes de habilitar el formulario para no cotizar en COP por error.
  const venueDetail = useQuery({
    // Clave propia: aquí solo se guarda la moneda y no debe pisar la ficha
    // completa de `establishmentKeys.detail` que usan otras pantallas.
    queryKey: establishmentKeys.currency(targetVenueId || 'none'),
    queryFn: async () => {
      try {
        const detail = await fetchEstablishment(targetVenueId);
        return { currency: detail.currency };
      } catch (error) {
        // Mis Canchas exige space:read, no establishment:read. Si la ficha
        // interna responde 403, el perfil público de la sede sí publica su
        // moneda y permite cotizar sin abrir datos privados.
        const targetVenue = venues.find((item) => item.id === targetVenueId);
        if (error instanceof ApiError && error.status === 403 && targetVenue?.slug) {
          const profile = await fetchPublicEstablishment(targetVenue.slug);
          return { currency: profile.currency };
        }
        throw error;
      }
    },
    enabled: creating && Boolean(targetVenueId),
    retry: shouldRetry,
  });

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
            {venueDetail.isPending && (
              <p className="dash-empty">Cargando la moneda de la sede…</p>
            )}
            {venueDetail.isError && (
              <div role="alert">
                <p className="dash-form-error">
                  No pudimos cargar la configuración de la sede.
                </p>
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => void venueDetail.refetch()}
                >
                  Reintentar
                </button>
              </div>
            )}
            {!venueDetail.data && (
              <button
                type="button"
                className="button button-ghost button-compact"
                onClick={() => setCreating(false)}
              >
                Cancelar
              </button>
            )}
            {venueDetail.data && (
              <CourtForm
                key={targetVenueId}
                establishmentId={targetVenueId}
                currency={venueDetail.data.currency}
                space={null}
                onClose={() => setCreating(false)}
                onSaved={() => setCreating(false)}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
