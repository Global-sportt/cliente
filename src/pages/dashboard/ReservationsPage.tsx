import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import { establishmentKeys, fetchSpaceAvailability, type AvailabilitySlot } from '../../api/establishments';
import {
  createTenantBooking,
  updateBookingStatus,
  venueKeys,
  type Booking,
  type BookingStatus,
  type PaymentMethod,
} from '../../api/venue';
import { BookingPaymentModal } from '../../components/dashboard/BookingPaymentModal';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { toBookingView, type BookingView } from '../../dashboard/bookingView';
import { formatMinor, type SportKind } from '../../dashboard/model';
import { useVenueData } from '../../dashboard/useVenueData';
import { formatClock } from '../../dashboard/venueTime';

const RESERVATION_PAYMENTS: { id: PaymentMethod; label: string; hint: string }[] = [
  { id: 'cash', label: 'Efectivo', hint: 'Cobro presencial en la sede' },
  { id: 'transfer', label: 'Transferencia', hint: 'Registro manual del comprobante' },
  {
    id: 'card',
    label: 'Tarjeta / DaviPay',
    hint: 'PSE, Daviplata, efectivo, QR Bre-B y tarjetas',
  },
];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ReservationsPage() {
  const data = useVenueData();
  const queryClient = useQueryClient();
  const [courtId, setCourtId] = useState('');
  const [date, setDate] = useState('');
  const [playerDraft, setPlayerDraft] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [chosen, setChosen] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState(0);
  const [selected, setSelected] = useState<BookingView | null>(null);
  const [checkoutQueue, setCheckoutQueue] = useState<Booking[]>([]);
  const [checkoutIndex, setCheckoutIndex] = useState(0);
  const activeCheckout = checkoutQueue[checkoutIndex] ?? null;

  useEffect(() => {
    if (!date && data.today) setDate(data.today);
  }, [data.today, date]);

  const availability = useQuery({
    queryKey: establishmentKeys.availability(data.establishmentId ?? 'none', courtId, date),
    queryFn: () => fetchSpaceAvailability(data.establishmentId!, courtId, date),
    enabled: Boolean(data.establishmentId && courtId && date),
    retry: shouldRetry,
  });

  const freeSlots = (availability.data?.slots ?? []).filter((slot) => slot.available);
  const timeZone = availability.data?.timezone ?? data.timeZone ?? 'UTC';

  const views = useMemo(() => {
    if (!data.timeZone || !data.bookings.data) return [];
    return [...data.bookings.data]
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt))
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

  const create = useMutation({
    mutationFn: async (slots: AvailabilitySlot[]) => {
      const playerId = resolvePlayer(playerDraft, customerId);
      if (!data.establishmentId || !playerId) {
        throw new Error('Elige un jugador activo.');
      }
      const bookings: Booking[] = [];
      for (const slot of slots) {
        const booking = await createTenantBooking(
          data.establishmentId,
          {
            spaceId: courtId,
            playerId,
            paymentMethod,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
          },
          crypto.randomUUID(),
        );
        bookings.push(booking);
      }
      return { count: bookings.length, bookings, paymentMethod };
    },
    onSuccess: (result) => {
      if (result.paymentMethod === 'card') {
        const pending = result.bookings.filter((item) => item.status === 'pending_payment');
        setCheckoutQueue(pending);
        setCheckoutIndex(0);
        setCreated(0);
      } else {
        setCheckoutQueue([]);
        setCreated(result.count);
      }
      setChosen([]);
      setFormError(null);
    },
    onSettled: async () => {
      if (!data.establishmentId) return;
      await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
      await queryClient.invalidateQueries({ queryKey: venueKeys.customers(data.establishmentId) });
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.availability(data.establishmentId, courtId, date),
      });
    },
    onError: (error) => setFormError(apiMessage(error)),
  });

  function closeCheckout() {
    setCheckoutQueue([]);
    setCheckoutIndex(0);
  }

  function advanceCheckout() {
    if (checkoutIndex + 1 < checkoutQueue.length) {
      setCheckoutIndex((index) => index + 1);
      return;
    }
    const paidCount = checkoutQueue.length;
    closeCheckout();
    setCreated(paidCount);
  }

  function openCheckoutFor(booking: Booking) {
    setCheckoutQueue([booking]);
    setCheckoutIndex(0);
  }

  const statusChange = useMutation({
    mutationFn: (input: { id: string; status: BookingStatus }) =>
      updateBookingStatus(data.establishmentId!, input.id, input.status),
    onSuccess: async (booking) => {
      if (!data.establishmentId || !data.timeZone) return;
      await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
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
  });

  function submit() {
    setCreated(0);
    const playerId = resolvePlayer(playerDraft, customerId);
    if (!data.establishmentId) {
      setFormError('No hay una sede activa.');
      return;
    }
    if (!courtId) {
      setFormError('Selecciona una cancha.');
      return;
    }
    if (!playerId) {
      setFormError(
        playerDraft.trim()
          ? 'El id del jugador debe ser un UUID.'
          : 'Selecciona un cliente o escribe el id de un jugador activo.',
      );
      return;
    }
    const slots = freeSlots.filter((slot) => chosen.includes(slot.startsAt));
    if (slots.length === 0) {
      setFormError('Selecciona al menos una franja libre.');
      return;
    }
    setFormError(null);
    create.mutate(slots);
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reservas</h2>
          <p>La sede, la cancha y el jugador van en la petición. El precio lo calcula el servidor.</p>
        </div>
        <VenueSwitch />
      </header>
      <div className="dash-split">
        <div className="dash-card">
          <div className="dash-card-head">
            <h2>Agendadas</h2>
          </div>
          {data.bookings.isPending && data.establishmentId && <p className="dash-empty">Cargando reservas…</p>}
          {data.bookings.isError && <p className="dash-empty">{apiMessage(data.bookings.error)}</p>}
          {data.bookings.isSuccess && views.length === 0 && (
            <p className="dash-empty">Todavía no hay reservas en esta sede.</p>
          )}
          <ul className="dash-bookings dash-bookings-page">
            {views.map((reservation) => (
              <li key={reservation.id}>
                <button
                  type="button"
                  className="dash-booking"
                  onClick={() => {
                    statusChange.reset();
                    setSelected(reservation);
                  }}
                >
                  <span className={`dash-sport dash-sport-${reservation.sport as SportKind}`} aria-hidden="true" />
                  <span>
                    <strong>{reservation.court}</strong>
                    <small>{reservation.when}</small>
                  </span>
                  <em className={reservation.status === 'confirmed' ? 'is-ok' : 'is-pending'}>
                    {reservation.statusLabel}
                  </em>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <section className="dash-card dash-create" aria-labelledby="create-title">
          <div className="dash-create-art" aria-hidden="true" />
          <h2 id="create-title">Crear Reserva</h2>
          <p>Elige cancha, fecha y una franja que la API marque como libre.</p>
          <label>
            <CourtGlyph />
            <select
              value={courtId}
              onChange={(event) => {
                setCourtId(event.target.value);
                setChosen([]);
              }}
              disabled={data.courtsStatus !== 'ready' || data.courts.length === 0}
            >
              <option value="">
                {data.courtsStatus === 'loading'
                  ? 'Cargando canchas…'
                  : data.courts.length === 0
                    ? 'No hay canchas registradas'
                    : 'Selecciona una cancha'}
              </option>
              {data.courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          <label className="dash-field">
            Fecha local de la sede
            <input type="date" value={date} onChange={(event) => {
              setDate(event.target.value);
              setChosen([]);
            }} />
          </label>
          <label>
            <CourtGlyph />
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">
                {data.customers.isPending ? 'Cargando clientes…' : 'Cliente con reservas'}
              </option>
              {(data.customers.data ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.displayName?.trim() || customer.email}
                </option>
              ))}
            </select>
          </label>
          <label className="dash-field">
            Id del jugador
            <input
              value={playerDraft}
              onChange={(event) => setPlayerDraft(event.target.value)}
              placeholder="UUID si todavía no tiene reservas"
              autoComplete="off"
            />
          </label>
          <div className="dash-payment-pick" role="radiogroup" aria-label="Método de pago">
            {RESERVATION_PAYMENTS.map((method) => (
              <button
                key={method.id}
                type="button"
                role="radio"
                aria-checked={paymentMethod === method.id}
                className={paymentMethod === method.id ? 'is-on' : undefined}
                onClick={() => setPaymentMethod(method.id)}
              >
                <strong>{method.label}</strong>
                <small>{method.hint}</small>
              </button>
            ))}
          </div>
          <div className="dash-slots">
            {!courtId || !date ? <p className="dash-empty">Selecciona cancha y fecha para ver franjas.</p> : null}
            {availability.isPending && courtId && date && <p className="dash-empty">Cargando disponibilidad…</p>}
            {availability.isError && <p className="dash-form-error">{apiMessage(availability.error)}</p>}
            {availability.isSuccess && freeSlots.length === 0 && (
              <p className="dash-empty">No hay franjas libres ese día.</p>
            )}
            {freeSlots.map((slot) => {
              const on = chosen.includes(slot.startsAt);
              return (
                <button
                  key={slot.startsAt}
                  type="button"
                  className={on ? 'is-on' : undefined}
                  aria-pressed={on}
                  onClick={() =>
                    setChosen((current) =>
                      current.includes(slot.startsAt)
                        ? current.filter((item) => item !== slot.startsAt)
                        : [...current, slot.startsAt],
                    )
                  }
                >
                  <span>
                    {formatClock(slot.startsAt, timeZone)} – {formatClock(slot.endsAt, timeZone)}
                  </span>
                  <small>{formatMinor(slot.priceMinor)}</small>
                </button>
              );
            })}
          </div>
          {formError && <p className="dash-form-error">{formError}</p>}
          {created > 0 && (
            <p className="dash-form-ok">
              {created === 1 ? 'Reserva creada.' : `${created} reservas creadas.`}
            </p>
          )}
          <button className="dash-lime" type="button" disabled={create.isPending} onClick={submit}>
            {create.isPending ? 'Creando…' : 'Crear Reserva'}
          </button>
        </section>
      </div>
      <ReservationDetail
        reservation={selected}
        onClose={() => setSelected(null)}
        onPay={
          selected?.status === 'pending_payment' && data.establishmentId
            ? () => {
                const raw = data.bookings.data?.find((item) => item.id === selected.id);
                if (!raw) return;
                setSelected(null);
                openCheckoutFor(raw);
              }
            : undefined
        }
        onStatus={
          data.establishmentId && selected
            ? (status) => statusChange.mutate({ id: selected.id, status })
            : undefined
        }
        statusPending={statusChange.isPending}
        statusError={statusChange.isError ? apiMessage(statusChange.error) : null}
      />
      {activeCheckout && data.establishmentId && (
        <BookingPaymentModal
          establishmentId={data.establishmentId}
          booking={activeCheckout}
          queueLabel={
            checkoutQueue.length > 1
              ? `${checkoutIndex + 1} de ${checkoutQueue.length}`
              : undefined
          }
          onClose={closeCheckout}
          onContinue={advanceCheckout}
        />
      )}
    </section>
  );
}

function resolvePlayer(draft: string, customerId: string): string | null {
  const typed = draft.trim();
  if (typed) return UUID_PATTERN.test(typed) ? typed : null;
  return customerId || null;
}

function CourtGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 4v16M3 12h18" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
