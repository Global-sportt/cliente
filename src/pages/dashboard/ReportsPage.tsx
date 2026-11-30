import { ReservationChart } from '../../components/dashboard/ReservationChart';
import { SampleBadge } from '../../components/dashboard/SampleBadge';
import { formatCount, formatMoney, previewStats } from '../../dashboard/model';

export function ReportsPage() {
  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reportes</h2>
          <p>Reservas e ingresos del mes en un solo vistazo.</p>
        </div>
        <SampleBadge />
      </header>
      <div className="dash-report-stats">
        <article>
          <SampleBadge />
          <strong>{formatCount(previewStats.reservations)}</strong>
          <span>Reservas este mes</span>
        </article>
        <article>
          <SampleBadge />
          <strong>{formatMoney(previewStats.incomeMinor)}</strong>
          <span>Ingresos este mes</span>
        </article>
        <article>
          <SampleBadge />
          <strong>{formatCount(previewStats.clients)}</strong>
          <span>Clientes activos</span>
        </article>
      </div>
      <ReservationChart />
    </section>
  );
}
