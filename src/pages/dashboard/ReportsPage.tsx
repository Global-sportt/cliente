import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiMessage } from '../../api/establishments';
import { closeDay, reopenDay } from '../../api/venue';
import { ReservationChart } from '../../components/dashboard/ReservationChart';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { chartFromBookings, monthSummary } from '../../dashboard/bookingView';
import { formatCount, formatMinor, type ChartRange, type ChartPoint } from '../../dashboard/model';
import { useVenueData } from '../../dashboard/useVenueData';

const EMPTY_SERIES: Record<ChartRange, ChartPoint[]> = { '7': [], '30': [], '90': [] };

export function ReportsPage() {
  const data = useVenueData();
  const queryClient = useQueryClient();
  const month = data.timeZone && data.today && data.bookings.data
    ? monthSummary(data.bookings.data, data.timeZone, data.today)
    : null;
  const series = data.timeZone && data.today && data.bookings.data
    ? chartFromBookings(data.bookings.data, data.timeZone, data.today)
    : EMPTY_SERIES;
  const customers = data.customers.data ?? [];
  const closes = data.dayCloses.data ?? [];
  const todayClose = closes.find((item) => item.date === data.today);
  const closed = Boolean(todayClose && !todayClose.reopenedAt);

  const dayAction = useMutation({
    mutationFn: () => {
      if (!data.establishmentId || !data.today) throw new Error('No hay una sede activa.');
      return closed
        ? reopenDay(data.establishmentId, data.today)
        : closeDay(data.establishmentId, data.today);
    },
    onSuccess: async () => {
      if (!data.establishmentId) return;
      await queryClient.invalidateQueries({ queryKey: ['day-closes', data.establishmentId] });
    },
  });

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reportes</h2>
          <p>
            Los ingresos suman reservas confirmadas, en cancha, completadas y no asistió. El cierre del día es otra
            operación.
          </p>
        </div>
        <VenueSwitch />
      </header>
      <div className="dash-report-stats">
        <article>
          <strong>{figure(data.establishmentId, data.bookings.isPending || !month, data.bookings.isError, month ? formatCount(month.reservations) : '0')}</strong>
          <span>Reservas este mes</span>
        </article>
        <article>
          <strong>{figure(data.establishmentId, data.bookings.isPending || !month, data.bookings.isError, month ? formatMinor(month.income) : formatMinor(0))}</strong>
          <span>Ingresos del mes</span>
        </article>
        <article>
          <strong>
            {figure(
              data.establishmentId,
              data.customers.isPending,
              data.customers.isError,
              customers.length >= 100 ? '100+' : formatCount(customers.length),
            )}
          </strong>
          <span>Clientes con reservas</span>
        </article>
      </div>
      {data.bookings.isError && <p className="dash-empty">{apiMessage(data.bookings.error)}</p>}
      <ReservationChart
        series={series}
        pending={Boolean(data.establishmentId) && (data.bookings.isPending || data.detail.isPending)}
        error={data.bookings.isError ? apiMessage(data.bookings.error) : null}
      />
      <section className="dash-card dash-closes" aria-labelledby="closes-title">
        <div className="dash-card-head">
          <h2 id="closes-title">Cierres del mes</h2>
          <button
            type="button"
            disabled={!data.today || !data.establishmentId || dayAction.isPending || data.dayCloses.isError}
            onClick={() => dayAction.mutate()}
          >
            {dayAction.isPending ? 'Guardando…' : closed ? 'Reabrir hoy' : 'Cerrar hoy'}
          </button>
        </div>
        <p>El cierre usa la fecha local de la sede, en formato YYYY-MM-DD.</p>
        {data.dayCloses.isPending && data.establishmentId && <p className="dash-empty">Cargando cierres…</p>}
        {data.dayCloses.isError && <p className="dash-empty">{apiMessage(data.dayCloses.error)}</p>}
        {dayAction.isError && <p className="dash-form-error">{apiMessage(dayAction.error)}</p>}
        {data.dayCloses.isSuccess && closes.length === 0 && (
          <p className="dash-empty">Este mes todavía no tiene días cerrados.</p>
        )}
        {closes.length > 0 && (
          <ul className="dash-close-list">
            {closes.map((item) => (
              <li key={item.id}>
                <strong>{item.date}</strong>
                <span>{formatMinor(item.totalMinor)}</span>
                <em>{item.reopenedAt ? 'Reabierto' : 'Cerrado'}</em>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="dash-card" aria-labelledby="customers-title">
        <div className="dash-card-head">
          <h2 id="customers-title">Clientes</h2>
        </div>
        <p>La lista trae como máximo 100 clientes, ordenados por id. Cuenta todas sus reservas, no solo las activas.</p>
        {data.customers.isError && <p className="dash-empty">{apiMessage(data.customers.error)}</p>}
        {data.customers.isSuccess && customers.length === 0 && (
          <p className="dash-empty">Todavía no hay clientes con reservas.</p>
        )}
        {customers.length > 0 && (
          <ul className="dash-close-list">
            {customers.map((customer) => (
              <li key={customer.id}>
                <strong>{customer.displayName?.trim() || customer.email}</strong>
                <span>{customer.email}</span>
                <em>{formatCount(customer.bookingsCount)}</em>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function figure(establishmentId: string | null, pending: boolean, failed: boolean, value: string): string {
  if (!establishmentId) return '—';
  if (pending) return '…';
  if (failed) return '—';
  return value;
}
