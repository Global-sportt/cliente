import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { apiMessage } from '../../api/establishments';
import type { EstablishmentCustomer } from '../../api/venue';
import { closeDay, reopenDay } from '../../api/venue';
import { ReservationChart } from '../../components/dashboard/ReservationChart';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { chartFromBookings, monthSummary } from '../../dashboard/bookingView';
import { formatCount, formatMinor, type ChartRange, type ChartPoint } from '../../dashboard/model';
import { promoCodeUrlForClient } from '../../dashboard/promoCodeNavigation';
import { useVenueData } from '../../dashboard/useVenueData';
import { usePermissions } from '../../auth/usePermissions';

const EMPTY_SERIES: Record<ChartRange, ChartPoint[]> = { '7': [], '30': [], '90': [] };
const MVP_LIMIT = 10;

export function ReportsPage() {
  const data = useVenueData();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const queryClient = useQueryClient();
  const canViewRecaudo = permissions.requirePermission('report:read', { scope: 'tenant' });
  const month = data.timeZone && data.today && data.bookings.data
    ? monthSummary(data.bookings.data, data.timeZone, data.today)
    : null;
  const series = data.timeZone && data.today && data.bookings.data
    ? chartFromBookings(data.bookings.data, data.timeZone, data.today)
    : EMPTY_SERIES;
  const customers = data.customers.data ?? [];
  const topMvp = useMemo(
  () =>
    [...customers]
      .sort((a, b) => b.bookingsCount - a.bookingsCount || a.id.localeCompare(b.id))
      .slice(0, MVP_LIMIT),
    [customers],
  );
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
            Los ingresos suman reservas confirmadas, en cancha, completadas y no asistió. El cierre de turno es otra
            operación.
          </p>
          {data.establishmentId && canViewRecaudo ? (
            <p className="dash-page-links">
              <Link className="button button-ghost button-compact" to={`/panel/${data.establishmentId}/recaudo`}>
                Ir a recaudo del establecimiento
              </Link>
            </p>
          ) : null}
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
          <h2 id="closes-title">Cierre de turno</h2>
          <button
            type="button"
            disabled={!data.today || !data.establishmentId || dayAction.isPending || data.dayCloses.isError}
            onClick={() => dayAction.mutate()}
          >
            {dayAction.isPending ? 'Guardando…' : closed ? 'Reabrir turno de hoy' : 'Cerrar turno de hoy'}
          </button>
        </div>
        <p>
          Registra el cierre del turno con la fecha local de la sede (YYYY-MM-DD). Aquí ves los turnos cerrados en el
          mes en curso.
        </p>
        {data.dayCloses.isPending && data.establishmentId && <p className="dash-empty">Cargando cierres…</p>}
        {data.dayCloses.isError && <p className="dash-empty">{apiMessage(data.dayCloses.error)}</p>}
        {dayAction.isError && <p className="dash-form-error">{apiMessage(dayAction.error)}</p>}
        {data.dayCloses.isSuccess && closes.length === 0 && (
          <p className="dash-empty">Este mes todavía no hay turnos cerrados.</p>
        )}
        {closes.length > 0 && (
          <ul className="dash-close-list">
            {closes.map((item) => (
              <li key={item.id}>
                <strong>{item.date}</strong>
                <span>{formatMinor(item.totalMinor)}</span>
                <em>{item.reopenedAt ? 'Turno reabierto' : 'Turno cerrado'}</em>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="dash-card" aria-labelledby="customers-title">
        <div className="dash-card-head">
          <h2 id="customers-title">Tus MVP</h2>
        </div>
        <p>
          Los {MVP_LIMIT} clientes con más reservas en este establecimiento. Cuenta todas sus reservas, no solo las
          activas.
        </p>
        {data.customers.isError && <p className="dash-empty">{apiMessage(data.customers.error)}</p>}
        {data.customers.isSuccess && topMvp.length === 0 && (
          <p className="dash-empty">Todavía no hay clientes con reservas.</p>
        )}
        {topMvp.length > 0 && (
          <ul className="dash-close-list dash-mvp-list">
            {topMvp.map((customer) => (
              <li key={customer.id}>
                <strong>{customerLabel(customer)}</strong>
                <span>{customer.email}</span>
                <em>{formatCount(customer.bookingsCount)} reservas</em>
                <Link
                  className="button button-ghost button-compact"
                  to={promoCodeUrlForClient(customer.id)}
                  state={{ assignClient: assignClientFromCustomer(customer) }}
                >
                  Regalar código promocional
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function customerLabel(customer: EstablishmentCustomer): string {
  return customer.displayName?.trim() || customer.email;
}

function assignClientFromCustomer(customer: EstablishmentCustomer) {
  return {
    id: customer.id,
    name: customerLabel(customer),
    email: customer.email,
  };
}

function figure(establishmentId: string | null, pending: boolean, failed: boolean, value: string): string {
  if (!establishmentId) return '—';
  if (pending) return '…';
  if (failed) return '—';
  return value;
}
