import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ReservationChart } from '../../components/dashboard/ReservationChart';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { SampleBadge } from '../../components/dashboard/SampleBadge';
import {
  formatCount,
  formatMoney,
  previewReservations,
  previewStats,
  type CourtItem,
  type ReservationItem,
  type SportKind,
} from '../../dashboard/model';
import { useOwnerCourts } from '../../dashboard/useOwnerCourts';

export function DashboardPage() {
  const { courts, courtCount, courtsStatus } = useOwnerCourts();
  const [selected, setSelected] = useState<ReservationItem | null>(null);
  const courtValue = courtsStatus === 'ready' ? formatCount(courtCount) : courtsStatus === 'error' ? '—' : '…';

  return (
    <div className="dash-home">
      <section className="dash-stats" aria-label="Resumen">
        <Stat
          to="/panel/canchas"
          icon="courts"
          value={courtValue}
          label="Canchas registradas"
        />
        <Stat
          to="/panel/reservas"
          icon="calendar"
          value={formatCount(previewStats.reservations)}
          label="Reservas este mes"
          sample
        />
        <Stat
          to="/panel/reportes"
          icon="wallet"
          value={formatMoney(previewStats.incomeMinor)}
          label="Ingresos este mes"
          sample
        />
        <Stat
          to="/panel/reportes"
          icon="people"
          value={formatCount(previewStats.clients)}
          label="Clientes activos"
          sample
        />
      </section>

      <div className="dash-split">
        <ReservationChart />
        <Link className="dash-card dash-create dash-create-link" to="/panel/reservas">
          <div className="dash-create-art" aria-hidden="true" />
          <h2 id="create-title">Crear Reserva</h2>
          <p>Elige la cancha y los horarios desde Reservas.</p>
          <span className="dash-lime">
            <CalendarPlus /> Ir a reservas
          </span>
        </Link>
      </div>

      <div className="dash-split dash-split-bottom">
        <section className="dash-card" aria-labelledby="courts-title">
          <div className="dash-card-head">
            <h2 id="courts-title">
              <CourtGlyph /> Mis Canchas
            </h2>
            <Link to="/panel/canchas">Ver todas</Link>
          </div>
          <div className="dash-courts">
            <CourtCards courts={courts} status={courtsStatus} />
          </div>
        </section>

        <section className="dash-card" aria-labelledby="latest-title">
          <div className="dash-card-head">
            <h2 id="latest-title">Últimas Reservas</h2>
            <span className="dash-card-tools">
              <SampleBadge />
              <Link to="/panel/reservas">Ver todas</Link>
            </span>
          </div>
          <ul className="dash-bookings">
            {previewReservations.map((reservation) => (
              <BookingRow
                key={reservation.id}
                reservation={reservation}
                onOpen={() => setSelected(reservation)}
              />
            ))}
          </ul>
        </section>
      </div>
      <ReservationDetail reservation={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function Stat({
  to,
  icon,
  value,
  label,
  sample = false,
}: {
  to: string;
  icon: 'courts' | 'calendar' | 'wallet' | 'people';
  value: string;
  label: string;
  sample?: boolean;
}) {
  return (
    <Link className="dash-stat" to={to}>
      <span className={`dash-stat-icon dash-stat-${icon}`} aria-hidden="true">
        {icon === 'courts' && <CourtGlyph />}
        {icon === 'calendar' && <CalendarPlus />}
        {icon === 'wallet' && <WalletGlyph />}
        {icon === 'people' && <PeopleGlyph />}
      </span>
      <span>
        {sample && <SampleBadge />}
        <strong>{value}</strong>
        <small>{label}</small>
      </span>
      <Chevron />
    </Link>
  );
}

function CourtCards({
  courts,
  status,
}: {
  courts: CourtItem[];
  status: 'loading' | 'error' | 'ready';
}) {
  if (status === 'loading') return <p className="dash-empty">Cargando canchas…</p>;
  if (status === 'error') return <p className="dash-empty">No pudimos cargar las canchas.</p>;
  if (courts.length === 0) return <p className="dash-empty">Todavía no tienes canchas registradas.</p>;
  return courts.slice(0, 4).map((court) => <CourtCard key={court.id} court={court} />);
}

function CourtCard({ court }: { court: CourtItem }) {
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
  if (!court.href) return <article className="dash-court">{body}</article>;
  return (
    <Link className="dash-court" to={court.href}>
      {body}
    </Link>
  );
}

function BookingRow({
  reservation,
  onOpen,
}: {
  reservation: ReservationItem;
  onOpen: () => void;
}) {
  return (
    <li>
      <button type="button" className="dash-booking" onClick={onOpen}>
        <SportMark sport={reservation.sport} />
        <span>
          <strong>{reservation.court}</strong>
          <small>{reservation.when}</small>
        </span>
        <em className={reservation.status === 'confirmed' ? 'is-ok' : 'is-pending'}>
          {reservation.status === 'confirmed' ? 'Confirmada' : 'Pendiente'}
        </em>
      </button>
    </li>
  );
}

function SportMark({ sport }: { sport: SportKind }) {
  return <span className={`dash-sport dash-sport-${sport}`} aria-hidden="true" />;
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
      <path d="M8 3.5v3M16 3.5v3M3.5 9.5h17M12 13v5M9.5 15.5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function WalletGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 10h18M16 14h2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PeopleGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="9" cy="9" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4 18c.8-2.4 2.6-3.5 5-3.5s4.2 1.1 5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="17" cy="9.5" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 14.6c1.6.3 2.8 1.2 3.5 2.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
