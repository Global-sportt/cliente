import { AddVenueCard, OwnerVenueCard } from '../../components/dashboard/OwnerVenueCard';
import { useOwnerDashboard } from '../../dashboard/useOwnerDashboard';

export function EstablecimientosPage() {
  const dashboard = useOwnerDashboard();

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Mis establecimientos</h2>
          <p>
            Cada establecimiento tiene sus canchas, reservas y contenido. El
            contenido se muestra a los jugadores de su ciudad.
          </p>
        </div>
      </header>

      {dashboard.pending ? (
        <p className="dash-empty">Cargando tus establecimientos…</p>
      ) : null}
      {!dashboard.pending && !dashboard.hasVenues ? (
        <p className="dash-empty">
          Tu cuenta aún no administra establecimientos activos.
        </p>
      ) : null}

      {dashboard.hasVenues ? (
        <div className="odash-venues odash-venues-page">
          {dashboard.venues.map((venue) => (
            <OwnerVenueCard key={venue.id} venue={venue} />
          ))}
          <AddVenueCard />
        </div>
      ) : null}

      <p className="odash-demo-note">
        La ciudad de las tarjetas es de demostración: la API todavía no expone
        la ciudad del establecimiento.
      </p>
    </section>
  );
}
