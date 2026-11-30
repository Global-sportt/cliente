import { useMemo, useState } from 'react';
import type { ChartPoint, ChartRange } from '../../dashboard/model';

const RANGES: { id: ChartRange; label: string }[] = [
  { id: '7', label: '7 días' },
  { id: '30', label: '30 días' },
  { id: '90', label: '90 días' },
];

export function ReservationChart({
  series,
  pending,
  error,
}: {
  series: Record<ChartRange, ChartPoint[]>;
  pending: boolean;
  error: string | null;
}) {
  const [range, setRange] = useState<ChartRange>('30');
  const points = series[range];
  const geometry = useMemo(() => layout(points), [points]);
  const peak = geometry.length === 0
    ? undefined
    : geometry.reduce((best, point) => (point.value > best.value ? point : best), geometry[0]);

  return (
    <section className="dash-card dash-chart-card" aria-labelledby="chart-title">
      <div className="dash-card-head">
        <h2 id="chart-title">
          <ChartGlyph /> Resumen de Reservas
        </h2>
        <div className="dash-ranges" role="tablist" aria-label="Periodo">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={range === item.id}
              className={range === item.id ? 'is-active' : undefined}
              onClick={() => setRange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {pending && <p className="dash-empty">Cargando reservas…</p>}
      {error && <p className="dash-empty">{error}</p>}
      {!pending && !error && points.length === 0 && (
        <p className="dash-empty">Todavía no hay reservas en este periodo.</p>
      )}
      {!pending && !error && points.length > 0 && (
        <div className="dash-chart">
          <svg viewBox="0 0 640 220" role="img" aria-label={`Reservas de los últimos ${range} días`}>
            {[0, 1, 2, 3, 4].map((line) => (
              <line
                key={line}
                x1="28"
                x2="624"
                y1={28 + line * 38}
                y2={28 + line * 38}
                className="dash-grid"
              />
            ))}
            <polyline points={geometry.map((point) => `${point.x},${point.y}`).join(' ')} className="dash-line" />
            {geometry.map((point) => (
              <circle key={point.label} cx={point.x} cy={point.y} r="4" className="dash-dot" />
            ))}
            {peak && (
              <g className="dash-tip" transform={`translate(${Math.min(peak.x, 520)}, ${Math.max(peak.y - 46, 8)})`}>
                <rect width="112" height="36" rx="8" />
                <text x="56" y="15" textAnchor="middle">
                  {peak.value} reservas
                </text>
                <text x="56" y="28" textAnchor="middle">
                  {peak.label}
                </text>
              </g>
            )}
          </svg>
          <div className="dash-chart-labels">
            {geometry.map((point) => (
              <span key={`${point.label}-${point.x}`}>{point.label}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function layout(points: ChartPoint[]) {
  const width = 596;
  const height = 152;
  const max = Math.max(1, ...points.map((point) => point.value));
  return points.map((point, index) => ({
    ...point,
    x: 28 + (points.length === 1 ? width / 2 : (index * width) / (points.length - 1)),
    y: 28 + height - (point.value / max) * height,
  }));
}

function ChartGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 19V5M4 19h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="m7 14 4-4 3 2 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
