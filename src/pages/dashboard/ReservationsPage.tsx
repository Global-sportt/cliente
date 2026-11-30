import { useState } from 'react';
import { SchedulePicker, type SlotChoice } from '../../components/dashboard/SchedulePicker';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { SampleBadge } from '../../components/dashboard/SampleBadge';
import { previewReservations, type ReservationItem, type SportKind } from '../../dashboard/model';
import { useOwnerCourts } from '../../dashboard/useOwnerCourts';

export function ReservationsPage() {
  const { courts, courtsStatus } = useOwnerCourts();
  const [courtId, setCourtId] = useState(courts[0]?.id ?? '');
  const [slots, setSlots] = useState<SlotChoice[]>([]);
  const [selected, setSelected] = useState<ReservationItem | null>(null);

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reservas</h2>
          <p>Elige la cancha y los horarios, y revisa las que ya están agendadas.</p>
        </div>
      </header>
      <div className="dash-split">
        <div className="dash-card">
          <div className="dash-card-head">
            <h2>Agendadas</h2>
            <SampleBadge />
          </div>
          <ul className="dash-bookings dash-bookings-page">
            {previewReservations.map((reservation) => (
              <li key={reservation.id}>
                <button type="button" className="dash-booking" onClick={() => setSelected(reservation)}>
                  <span className={`dash-sport dash-sport-${reservation.sport as SportKind}`} aria-hidden="true" />
                  <span>
                    <strong>{reservation.court}</strong>
                    <small>{reservation.when}</small>
                  </span>
                  <em className={reservation.status === 'confirmed' ? 'is-ok' : 'is-pending'}>
                    {reservation.status === 'confirmed' ? 'Confirmada' : 'Pendiente'}
                  </em>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <section className="dash-card dash-create" aria-labelledby="create-title">
          <div className="dash-create-art" aria-hidden="true" />
          <h2 id="create-title">Crear Reserva</h2>
          <p>Selecciona una cancha y un horario para realizar una reserva.</p>
          <label>
            <CourtGlyph />
            <select
              value={courtId}
              onChange={(event) => setCourtId(event.target.value)}
              disabled={courtsStatus !== 'ready' || courts.length === 0}
            >
              <option value="">
                {courtsStatus === 'loading'
                  ? 'Cargando canchas…'
                  : courtsStatus === 'error'
                    ? 'No pudimos cargar las canchas'
                    : courts.length === 0
                      ? 'No hay canchas registradas'
                      : 'Selecciona una cancha'}
              </option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          {courtsStatus === 'ready' && courts.length === 0 && (
            <p className="dash-empty">Todavía no tienes canchas para reservar.</p>
          )}
          <SchedulePicker value={slots} onChange={setSlots} />
          <button className="dash-lime" type="button" disabled={slots.length === 0 || !courtId}>
            <CalendarPlus /> Crear Reserva
          </button>
        </section>
      </div>
      <ReservationDetail reservation={selected} onClose={() => setSelected(null)} />
    </section>
  );
}

function CourtGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 4v16M3 12h18" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CalendarPlus() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M8 3.5v3M16 3.5v3M3.5 9.5h17M12 13v5M9.5 15.5h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
