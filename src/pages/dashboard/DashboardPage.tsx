import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { Booking, BookingStatus } from '../../api/venue';
import { updateBookingStatus, venueKeys } from '../../api/venue';
import { apiMessage } from '../../api/establishments';
import { ReservationChart } from '../../components/dashboard/ReservationChart';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { removeBookingById } from '../../dashboard/bookingList';
import {
  chartFromBookings,
  monthSummary,
  toBookingView,
  type BookingView,
} from '../../dashboard/bookingView';
import {
  formatCount,
  formatMinor,
  type ChartPoint,
  type ChartRange,
  type CourtItem,
  type SportKind,
} from '../../dashboard/model';
import { useVenueData } from '../../dashboard/useVenueData';

const EMPTY_SERIES: Record<ChartRange, ChartPoint[]> = { '7': [], '30': [], '90': [] };

export function DashboardPage() {
  const toast = useToast();
  const data = useVenueData();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<BookingView | null>(null);
  const courtValue = data.courtsStatus === 'ready'
    ? formatCount(data.courtCount)
    : data.courtsStatus === 'error'
      ? '—'
      : '…';

  const month = data.timeZone && data.today && data.bookings.data
    ? monthSummary(data.bookings.data, data.timeZone, data.today)
    : null;
  const series = data.timeZone && data.today && data.bookings.data
    ? chartFromBookings(data.bookings.data, data.timeZone, data.today)
    : EMPTY_SERIES;
  const customers = data.customers.data;
  const customerValue = !data.establishmentId
    ? '—'
    : data.customers.isPending
      ? '…'
      : data.customers.isError
        ? '—'
        : customers && customers.length >= 100
          ? '100+'
          : formatCount(customers?.length ?? 0);

  const views = useMemo(() => {
    if (!data.timeZone || !data.bookings.data) return [];
    return [...data.bookings.data]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 4)
      .map((booking) =>
        toBookingView(
          booking,
          data.timeZone!,
          data.courts,
          data.customers.data ?? [],
          data.memberships.data ?? [],
          formatMinor(booking.totalMinor),
        ),
      );
  }, [data.bookings.data, data.courts, data.customers.data, data.memberships.data, data.timeZone]);

  const statusChange = useMutation({
    mutationFn: (input: { id: string; status: BookingStatus }) =>
      updateBookingStatus(data.establishmentId!, input.id, input.status),
    onSuccess: async (booking) => {
      if (!data.establishmentId) return;
      if (booking.status === 'cancelled') {
        queryClient.setQueryData<Booking[]>(venueKeys.bookings(data.establishmentId), (current) =>
          removeBookingById(current ?? [], booking.id),
        );
        setSelected((current) => (current?.id === booking.id ? null : current));
        await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
        toast.success({
          title: 'Reserva cancelada',
          message: `${booking.publicCode} se eliminó del listado.`,
        });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
      if (!data.timeZone) return;
      setSelected(
        toBookingView(
          booking,
          data.timeZone,
          data.courts,
          data.customers.data ?? [],
          data.memberships.data ?? [],
          formatMinor(booking.totalMinor),
        ),
      );
    },
    onError: (error) => {
      toast.error({ title: 'Error', message: apiMessage(error) });
    },
  });

  return (
    <div className="dash-home">
      <div className="dash-page-head">
        <div>
          <h2>Dashboard</h2>
          <p>{data.venue ? data.venue.name : 'Sede activa del panel.'}</p>
        </div>
        <VenueSwitch />
      </div>
      <section className="dash-stats" aria-label="Resumen">
        <Stat to="/panel/canchas" icon="courts" value={courtValue} label="Canchas registradas" />
        <Stat
          to="/panel/reservas"
          icon="calendar"
          value={statValue(data.establishmentId, data.bookings.isPending || !month, data.bookings.isError, month ? formatCount(month.reservations) : '0')}
          label="Reservas este mes"
        />
        <Stat
          to="/panel/reportes"
          icon="wallet"
          value={statValue(data.establishmentId, data.bookings.isPending || !month, data.bookings.isError, month ? formatMinor(month.income) : formatMinor(0))}
          label="Ingresos del mes"
        />
        <Stat to="/panel/reportes" icon="people" value={customerValue} label="Clientes con reservas" />
      </section>

      <div className="dash-split">
        <ReservationChart
          series={series}
          pending={Boolean(data.establishmentId) && (data.bookings.isPending || data.detail.isPending)}
          error={data.bookings.isError ? apiMessage(data.bookings.error) : null}
        />
        <Link className="dash-card dash-create dash-create-link" to="/panel/reservas">
          <div className="dash-create-art" aria-hidden="true" />
          <h2 id="create-title">Crear Reserva</h2>
          <p>Elige la cancha y una franja libre desde Reservas.</p>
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
            <CourtCards courts={data.courts} status={data.courtsStatus} />
          </div>
        </section>

        <section className="dash-card" aria-labelledby="latest-title">
          <div className="dash-card-head">
            <h2 id="latest-title">Últimas Reservas</h2>
            <Link to="/panel/reservas">Ver todas</Link>
          </div>
          {data.bookings.isPending && data.establishmentId && <p className="dash-empty">Cargando reservas…</p>}
          {data.bookings.isError && <p className="dash-empty">{apiMessage(data.bookings.error)}</p>}
          {data.bookings.isSuccess && views.length === 0 && (
            <p className="dash-empty">Todavía no hay reservas en esta sede.</p>
          )}
          <ul className="dash-bookings">
            {views.map((reservation) => (
              <BookingRow
                key={reservation.id}
                reservation={reservation}
                onOpen={() => {
                  statusChange.reset();
                  setSelected(reservation);
                }}
              />
            ))}
          </ul>
        </section>
      </div>
      <ReservationDetail
        reservation={selected}
        onClose={() => setSelected(null)}
        onStatus={
          data.establishmentId && selected
            ? (status) => statusChange.mutate({ id: selected.id, status })
            : undefined
        }
        statusPending={statusChange.isPending}
      />
    </div>
  );
}

function statValue(
  establishmentId: string | null,
  pending: boolean,
  failed: boolean,
  value: string,
): string {
  if (!establishmentId) return '—';
  if (pending) return '…';
  if (failed) return '—';
  return value;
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
  reservation: BookingView;
  onOpen: () => void;
}) {
  const settled =
    reservation.status === 'confirmed' ||
    reservation.status === 'checked_in' ||
    reservation.status === 'completed';
  return (
    <li>
      <button type="button" className="dash-booking" onClick={onOpen}>
        <SportMark sport={reservation.sport} />
        <span>
          <strong>{reservation.court}</strong>
          <small>{reservation.when}</small>
        </span>
        <em className={settled ? 'is-ok' : 'is-pending'}>{reservation.statusLabel}</em>
      </button>
    </li>
  );
}

function SportMark({ sport }: { sport: SportKind }) {
  return <span className={`dash-sport dash-sport-${sport}`} aria-hidden="true" />;
}

function Stat({
  to,
  icon,
  value,
  label,
}: {
  to: string;
  icon: 'courts' | 'calendar' | 'wallet' | 'people';
  value: string;
  label: string;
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
        <strong>{value}</strong>
        <small>{label}</small>
      </span>
      <Chevron />
    </Link>
  );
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
