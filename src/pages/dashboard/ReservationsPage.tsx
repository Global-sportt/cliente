import { previewReservations, type SportKind } from '../../dashboard/model';

export function ReservationsPage() {
  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reservas</h2>
          <p>Las reservas del día y las que siguen, listas para confirmar.</p>
        </div>
      </header>
      <div className="dash-card">
        <ul className="dash-bookings dash-bookings-page">
          {previewReservations.map((reservation) => (
            <li key={reservation.id}>
              <span className={`dash-sport dash-sport-${reservation.sport as SportKind}`} aria-hidden="true" />
              <span>
                <strong>{reservation.court}</strong>
                <small>{reservation.when}</small>
              </span>
              <em className={reservation.status === 'confirmed' ? 'is-ok' : 'is-pending'}>
                {reservation.status === 'confirmed' ? 'Confirmada' : 'Pendiente'}
              </em>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
