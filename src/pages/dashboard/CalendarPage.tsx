import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  fetchAgenda,
  updateBookingStatus,
  venueKeys,
  type AgendaBooking,
  type Booking,
  type BookingStatus,
} from '../../api/venue';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { personName, STATUS_LABEL, type BookingView } from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import { removeBookingById } from '../../dashboard/bookingList';
import { useVenueData } from '../../dashboard/useVenueData';
import { formatMonthTitle, formatSchedule, monthStart, shiftDate } from '../../dashboard/venueTime';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarPage() {
  const toast = useToast();
  const data = useVenueData();
  const queryClient = useQueryClient();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<BookingView | null>(null);
  const day = selectedDay ?? data.today;
  const monthAnchor = visibleMonth ?? data.today;

  const agenda = useQuery({
    queryKey: venueKeys.agenda(data.establishmentId ?? 'none', day ?? ''),
    queryFn: () => fetchAgenda(data.establishmentId!, day!),
    enabled: Boolean(data.establishmentId && day),
    retry: shouldRetry,
  });

  const statusChange = useMutation({
    mutationFn: (input: { id: string; status: BookingStatus }) =>
      updateBookingStatus(data.establishmentId!, input.id, input.status),
    onSuccess: async (booking) => {
      if (!data.establishmentId) return;
      if (booking.status === 'cancelled') {
        queryClient.setQueryData(venueKeys.bookings(data.establishmentId), (current) =>
          removeBookingById((current as Booking[]) ?? [], booking.id),
        );
        setSelected((current) => (current?.id === booking.id ? null : current));
        toast.success({
          title: 'Reserva cancelada',
          message: `${booking.publicCode} se eliminó del listado.`,
        });
      } else {
        setSelected((current) =>
          current && current.id === booking.id
            ? { ...current, status: booking.status, statusLabel: STATUS_LABEL[booking.status] }
            : current,
        );
      }
      await queryClient.invalidateQueries({
        queryKey: venueKeys.agenda(data.establishmentId, day ?? ''),
      });
      await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
    },
    onError: (error) => {
      toast.error({ title: 'Error', message: apiMessage(error) });
    },
  });

  const cells = monthAnchor ? monthCells(monthAnchor) : [];

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Calendario</h2>
          <p>
            {monthAnchor ? formatMonthTitle(monthAnchor) : 'Calendario de la sede'}. La agenda pide un día local
            YYYY-MM-DD.
          </p>
        </div>
        <VenueSwitch />
      </header>
      <div className="dash-card dash-calendar">
        <div className="dash-calendar-nav">
          <button
            type="button"
            onClick={() => monthAnchor && setVisibleMonth(previousMonth(monthAnchor))}
            disabled={!monthAnchor}
          >
            Anterior
          </button>
          <strong>{monthAnchor ? formatMonthTitle(monthAnchor) : '…'}</strong>
          <button
            type="button"
            onClick={() => monthAnchor && setVisibleMonth(nextMonth(monthAnchor))}
            disabled={!monthAnchor}
          >
            Siguiente
          </button>
        </div>
        <div className="dash-calendar-head">
          {WEEKDAYS.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>
        <div className="dash-calendar-grid">
          {cells.map((cell, index) =>
            cell ? (
              <button
                key={cell}
                type="button"
                className={[
                  cell === day ? 'is-selected' : '',
                  cell === data.today ? 'is-today' : '',
                ].filter(Boolean).join(' ') || undefined}
                onClick={() => setSelectedDay(cell)}
              >
                {Number(cell.slice(8))}
              </button>
            ) : (
              <span key={`empty-${index}`} />
            ),
          )}
        </div>
      </div>
      <section className="dash-agenda" aria-live="polite">
        {!data.establishmentId && <p className="dash-empty">No hay una sede activa.</p>}
        {agenda.isPending && data.establishmentId && <p className="dash-empty">Cargando la agenda…</p>}
        {agenda.isError && <p className="dash-empty">{apiMessage(agenda.error)}</p>}
        {agenda.data && (
          <>
            <p className="dash-agenda-total">
              {agenda.data.totals.bookings} reservas · {formatMinor(agenda.data.totals.revenueMinor)} en ingresos del día
            </p>
            {agenda.data.spaces.map((space) => (
              <article key={space.id} className="dash-card">
                <h3>{space.name}</h3>
                {space.bookings.length === 0 && <p className="dash-empty">Sin reservas.</p>}
                <ul className="dash-bookings">
                  {space.bookings.map((booking) => {
                    const view = agendaView(booking, agenda.data.timezone, data);
                    return (
                      <li key={booking.id}>
                        <button type="button" className="dash-booking" onClick={() => setSelected(view)}>
                          <span>
                            <strong>{view.client}</strong>
                            <small>{view.when}</small>
                          </span>
                          <em className={booking.status === 'confirmed' ? 'is-ok' : 'is-pending'}>
                            {view.statusLabel}
                          </em>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </>
        )}
      </section>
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
    </section>
  );
}

function agendaView(
  booking: AgendaBooking,
  timeZone: string,
  data: ReturnType<typeof useVenueData>,
): BookingView {
  const range = formatSchedule(booking.startsAt, booking.endsAt, timeZone);
  const court = data.courts.find((item) => item.id === booking.space.id);
  return {
    id: booking.id,
    publicCode: booking.publicCode,
    court: booking.space.name,
    when: range.when,
    schedule: range.schedule,
    priceLabel: formatMinor(booking.totalMinor),
    client: personName(booking.player.displayName, booking.player.email, 'Jugador'),
    administrator: null,
    status: booking.status,
    statusLabel: STATUS_LABEL[booking.status],
    sport: court?.sport ?? 'padel',
  };
}

function monthCells(anchor: string): Array<string | null> {
  const [year, month] = anchor.split('-').map(Number);
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthText = String(month).padStart(2, '0');
  return [
    ...Array<string | null>(firstWeekday).fill(null),
    ...Array.from({ length: days }, (_, index) => {
      const day = String(index + 1).padStart(2, '0');
      return `${year}-${monthText}-${day}`;
    }),
  ];
}

function previousMonth(key: string): string {
  return monthStart(shiftDate(monthStart(key), -1));
}

function nextMonth(key: string): string {
  const [year, month] = monthStart(key).split('-').map(Number);
  if (month === 12) return `${year + 1}-01-01`;
  return `${year}-${String(month + 1).padStart(2, '0')}-01`;
}
