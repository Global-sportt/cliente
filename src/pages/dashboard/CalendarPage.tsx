import { useMemo, useState } from 'react';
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
import { OwnerEventDialog } from '../../components/dashboard/OwnerEventDialog';
import { PlusGlyph, TrashGlyph } from '../../components/dashboard/content/ContentIcons';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { personName, STATUS_LABEL, type BookingView } from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import { removeBookingById } from '../../dashboard/bookingList';
import { useOwnerEvents } from '../../dashboard/useOwnerEvents';
import { useCapabilities } from '../../auth/useCapabilities';
import { useVenueData } from '../../dashboard/useVenueData';
import { formatMonthTitle, formatSchedule, monthStart, shiftDate } from '../../dashboard/venueTime';
import {
  EVENT_KIND_LABEL,
  eventDurationLabel,
  eventRange,
  eventsForSpace,
  eventsOnDate,
  globalEvents,
  type OwnerEvent,
} from '../../mocks/ownerEvents';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarPage() {
  const toast = useToast();
  const data = useVenueData();
  const queryClient = useQueryClient();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<BookingView | null>(null);
  const [eventOpen, setEventOpen] = useState(false);
  const day = selectedDay ?? data.today;
  const monthAnchor = visibleMonth ?? data.today;

  const ownerEvents = useOwnerEvents(data.establishmentId, data.today);
  const capabilities = useCapabilities(data.establishmentId ?? undefined);
  // `eventos.gestionar` es la capacidad de plan que exige la API para crear o
  // borrar eventos; ver el calendario y las reservas no la necesita.
  const canManageEvents = capabilities.hasCapability('eventos.gestionar');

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
  const eventDays = useMemo(
    () => new Set(ownerEvents.events.map((event) => event.date)),
    [ownerEvents.events],
  );
  const dayEvents = useMemo(
    () => (day ? eventsOnDate(ownerEvents.events, day) : []),
    [ownerEvents.events, day],
  );
  const globalDayEvents = globalEvents(dayEvents);
  const courtDayEvents = dayEvents.filter((event) => event.spaceId !== null);

  function removeEvent(event: OwnerEvent) {
    if (!canManageEvents) return;
    const persisted = ownerEvents.removeEvent(event.id);
    if (persisted) {
      toast.success({
        title: 'Evento eliminado',
        message: `${event.title} salió del calendario.`,
      });
      return;
    }
    toast.info({
      title: 'Baja solo en esta pestaña',
      message: `${event.title} salió del calendario, pero la baja no se pudo guardar: al recargar podría reaparecer.`,
    });
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Calendario</h2>
          <p>
            {monthAnchor ? formatMonthTitle(monthAnchor) : 'Calendario de la sede'}. Organiza el horario con
            reservas y eventos.{' '}
            <span className="dash-demo-note">Los eventos se guardan solo en este navegador.</span>
          </p>
        </div>
        <div className="dash-page-actions">
          {!data.establishmentId || canManageEvents ? (
            <button
              type="button"
              className="button button-primary button-compact"
              onClick={() => setEventOpen(true)}
              disabled={!data.establishmentId}
            >
              <PlusGlyph />
              Nuevo evento
            </button>
          ) : (
            <span className="dash-demo-note">
              Tu plan no incluye la gestión de eventos.
            </span>
          )}
          <VenueSwitch />
        </div>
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
                <span>{Number(cell.slice(8))}</span>
                {eventDays.has(cell) ? (
                  <span className="dash-calendar-dot" aria-label="Tiene eventos" />
                ) : null}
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
              {agenda.data.totals.bookings} reservas · {dayEvents.length} eventos ·{' '}
              {formatMinor(agenda.data.totals.revenueMinor, agenda.data.currency)} en ingresos del día
            </p>
          </>
        )}
        {!agenda.data && dayEvents.length > 0 && (
          <p className="dash-agenda-total">{dayEvents.length} eventos</p>
        )}
        {globalDayEvents.length > 0 && (
          <article className="dash-card">
            <h3>Toda la sede</h3>
            <EventList
              events={globalDayEvents}
              onRemove={canManageEvents ? removeEvent : undefined}
            />
          </article>
        )}
        {agenda.data?.spaces.map((space) => {
          const spaceEvents = eventsForSpace(dayEvents, space.id);
          return (
            <article key={space.id} className="dash-card">
              <h3>{space.name}</h3>
              {space.bookings.length === 0 && spaceEvents.length === 0 && (
                <p className="dash-empty">Sin reservas ni eventos.</p>
              )}
              {space.bookings.length > 0 && (
                <ul className="dash-bookings">
                  {space.bookings.map((booking) => {
                    const view = agendaView(booking, agenda.data!.timezone, data);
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
              )}
              {spaceEvents.length > 0 && (
                <EventList
                  events={spaceEvents}
                  onRemove={canManageEvents ? removeEvent : undefined}
                />
              )}
            </article>
          );
        })}
        {!agenda.data && courtDayEvents.length > 0 && (
          <article className="dash-card">
            <h3>Eventos por cancha</h3>
            <EventList
              events={courtDayEvents}
              onRemove={canManageEvents ? removeEvent : undefined}
            />
          </article>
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
      {eventOpen && canManageEvents && data.establishmentId && (
        <OwnerEventDialog
          open={eventOpen}
          establishmentId={data.establishmentId}
          spaces={data.courts.map((court) => ({ id: court.id, name: court.name }))}
          defaultDate={day ?? data.today ?? ''}
          events={ownerEvents.events}
          onClose={() => setEventOpen(false)}
        />
      )}
    </section>
  );
}

function EventList({
  events,
  onRemove,
}: {
  events: readonly OwnerEvent[];
  onRemove?: (event: OwnerEvent) => void;
}) {
  return (
    <ul className="dash-events">
      {events.map((event) => (
        <li key={event.id} className={`dash-event is-${event.kind}`}>
          <span className="dash-event-dot" aria-hidden="true" />
          <span className="dash-event-body">
            <strong>{event.title}</strong>
            <small>
              {eventRange(event)}
              {eventDurationLabel(event) ? ` · ${eventDurationLabel(event)}` : ''}
            </small>
            {event.notes ? <small className="dash-event-notes">{event.notes}</small> : null}
          </span>
          <em className={`dash-event-kind is-${event.kind}`}>{EVENT_KIND_LABEL[event.kind]}</em>
          {onRemove ? (
            <button
              type="button"
              className="content-icon-btn"
              aria-label={`Eliminar ${event.title}`}
              title="Eliminar evento"
              onClick={() => onRemove(event)}
            >
              <TrashGlyph />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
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
    priceLabel: formatMinor(booking.totalMinor, booking.currency),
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
