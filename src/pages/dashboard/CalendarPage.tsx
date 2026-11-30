import { SampleBadge } from '../../components/dashboard/SampleBadge';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const BUSY = new Set([7, 14, 21, 28, 29]);

export function CalendarPage() {
  const year = 2026;
  const month = 10;
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Calendario</h2>
          <p>Noviembre 2026. Los días marcados no son reservas reales.</p>
        </div>
        <SampleBadge />
      </header>
      <div className="dash-card dash-calendar">
        <div className="dash-calendar-head">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="dash-calendar-grid">
          {cells.map((day, index) => (
            <span
              key={index}
              className={day && BUSY.has(day) ? 'is-busy' : undefined}
            >
              {day ?? ''}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
