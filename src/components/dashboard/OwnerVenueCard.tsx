import { Link } from 'react-router-dom';
import { CREATE_ESTABLISHMENT_PATH } from '../../auth/managedEstablishments';
import { formatCount } from '../../dashboard/model';
import type { DashboardVenue } from '../../dashboard/useOwnerDashboard';

/**
 * Tarjeta de sede del inicio y de «Mis establecimientos».
 *
 * La portada es una cancha nocturna dibujada en CSS: la API todavía no expone
 * una foto (`coverImageUrl`). La ciudad sí viene del detalle de la sede; sin
 * ella la línea no se pinta en vez de mostrar una ciudad inventada.
 */
export function OwnerVenueCard({ venue }: { venue: DashboardVenue }) {
  const variant = variantFor(venue.id);
  const reservations =
    venue.reservations === null
      ? venue.failed
        ? 'Sin datos de reservas'
        : 'Cargando reservas…'
      : `${formatCount(venue.reservations)} ${
          venue.reservations === 1 ? 'reserva' : 'reservas'
        } este mes`;

  return (
    <article className="odash-venue">
      <div
        className={`odash-venue-cover${venue.active ? '' : ' is-off'}`}
        data-variant={variant}
      >
        <span
          className={venue.active ? 'odash-pill odash-pill-ok' : 'odash-pill odash-pill-off'}
        >
          {venue.active ? 'Activo' : 'Inactivo'}
        </span>
      </div>
      <div className="odash-venue-body">
        <h3>{venue.name}</h3>
        {venue.city ? (
          <p className="odash-venue-city">
            <PinGlyph /> {venue.city}
          </p>
        ) : null}
        <Link className="odash-venue-foot" to={venue.href}>
          <CalendarGlyph /> {reservations}
          <ChevronGlyph />
        </Link>
      </div>
    </article>
  );
}

export function AddVenueCard() {
  return (
    <Link
      className="odash-venue odash-venue-add"
      to={CREATE_ESTABLISHMENT_PATH}
      state={{ fromAddVenue: true }}
    >
      <span className="odash-add-circle" aria-hidden="true">
        <PlusGlyph />
      </span>
      <strong>Agregar establecimiento</strong>
      <small>Registrar una nueva sede</small>
    </Link>
  );
}

function variantFor(id: string): 0 | 1 {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % 2;
  }
  return hash as 0 | 1;
}

function iconProps(size: number) {
  return {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
}

function PinGlyph() {
  return (
    <svg {...iconProps(14)}>
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  );
}

function CalendarGlyph() {
  return (
    <svg {...iconProps(16)}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M8 3.5v3M16 3.5v3M3.5 9.5h17" />
    </svg>
  );
}

function ChevronGlyph() {
  return (
    <svg {...iconProps(16)}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function PlusGlyph() {
  return (
    <svg {...iconProps(26)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
