import {
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { AddVenueCard, OwnerVenueCard } from '../../components/dashboard/OwnerVenueCard';
import { formatRelativeTime, type ActivityItem } from '../../dashboard/activityFeed';
import { formatCount, formatMinor } from '../../dashboard/model';
import { trendLabel } from '../../dashboard/ownerMetrics';
import {
  useOwnerDashboard,
  type DashboardTotals,
} from '../../dashboard/useOwnerDashboard';
import { CategoryChip, StatusPill } from '../../components/dashboard/content/ContentUi';
import { PlanBanner } from '../../components/plans/PlanBanner';
import { useOwnerPlan } from '../../dashboard/useOwnerPlan';
import { planBannerVisible } from '../../lib/plans';
import { FirstAccessChecklist } from '../../components/dashboard/FirstAccessChecklist';
import { useActiveEstablishmentId } from '../../dashboard/activeVenue';
import { useFirstAccessChecklist } from '../../dashboard/useFirstAccessChecklist';
import { formatDate, type ContentState } from '../../mocks/ownerContent';
import { dayKeyFromInstant } from '../../dashboard/venueTime';

type FeedTab = 'noticias' | 'promociones';

interface FeedItem {
  id: string;
  title: string;
  text: string;
  imageUrl: string | null;
  category: string;
  state: ContentState;
  meta: string;
  venue: string;
}

const TABS: Array<{ id: FeedTab; label: string }> = [
  { id: 'noticias', label: 'Noticias' },
  { id: 'promociones', label: 'Promociones' },
];

export function DashboardPage() {
  const dashboard = useOwnerDashboard();
  const ownerPlan = useOwnerPlan();
  const totals = dashboard.totals;
  const showUpgrade = planBannerVisible({
    isOwner: dashboard.role.owner,
    planId: ownerPlan.plan?.id ?? null,
    promotionsState: dashboard.promotions.state,
    activePromotions: dashboard.promotions.active,
  });
  const pickedVenueId = useActiveEstablishmentId();
  const checklistVenueId =
    (pickedVenueId &&
      dashboard.venues.some((item) => item.id === pickedVenueId) &&
      pickedVenueId) ||
    dashboard.venues[0]?.id ||
    null;
  const checklist = useFirstAccessChecklist(checklistVenueId);
  const [tab, setTab] = useState<FeedTab>('noticias');
  const tabRefs = useRef<Partial<Record<FeedTab, HTMLButtonElement | null>>>({});

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next: FeedTab = tab === 'noticias' ? 'promociones' : 'noticias';
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const newsFeed: FeedItem[] = dashboard.content.news.map((item) => ({
    id: item.id,
    title: item.title,
    text: item.body,
    imageUrl: null,
    category: 'Noticias',
    // Una noticia publicada caduca cuando la API fija `endsAt` y ya pasó la
    // fecha local de su sede; sin fin de vigencia sigue visible.
    state: item.endsAt && item.endsAt.slice(0, 10) < item.today ? 'expired' : 'active',
    meta: `Publicado el ${formatDate(item.publishedAt.slice(0, 10))}`,
    venue: item.venueName,
  }));
  const promotionFeed: FeedItem[] = dashboard.promotions.feed.map((item) => {
    const since = item.startsAt
      ? formatDate(dayKeyFromInstant(item.startsAt, item.timeZone))
      : null;
    const until = item.endsAt
      ? formatDate(dayKeyFromInstant(item.endsAt, item.timeZone))
      : null;
    const vigencia =
      since && until
        ? `Vigencia: ${since} - ${until}`
        : since
          ? `Desde ${since}`
          : until
            ? `Hasta ${until}`
            : 'Sin vigencia definida';

    return {
      id: item.id,
      title: item.name,
      text: item.description ?? 'Sin descripción.',
      imageUrl: null,
      category: item.spaceName ?? 'Toda la sede',
      state: 'active',
      meta: vigencia,
      venue: item.venueName,
    };
  });

  return (
    <div className="dash-home odash">
      {showUpgrade && ownerPlan.plan && <PlanBanner planName={ownerPlan.plan.name} />}
      <div className="odash-kpi-block">
        <section className="odash-kpis" aria-label="Resumen del mes de todas tus sedes">
        <KpiCard
          tone="blue"
          icon={<CalendarGlyph />}
          value={figure(
            totals.state,
            totals.reservations === null ? '—' : formatCount(totals.reservations),
          )}
          label="Reservas este mes"
          trend={totals.reservationTrend}
        />
        <KpiCard
          tone="green"
          icon={<MoneyGlyph />}
          value={incomeValue(totals)}
          label="Ingresos este mes"
          trend={totals.incomeTrend}
        />
        <KpiCard
          tone="violet"
          icon={<StarGlyph />}
          value={figure(
            dashboard.promotions.state,
            dashboard.promotions.active === null
              ? '—'
              : formatCount(dashboard.promotions.active),
          )}
          label="Promociones activas"
          to="/panel/promociones"
        />
        <KpiCard
          tone="lime"
          icon={<TagGlyph />}
          value={figure(
            dashboard.promotions.state,
            dashboard.promotions.codes === null
              ? '—'
              : formatCount(dashboard.promotions.codes),
          )}
          label="Códigos creados"
          to="/panel/codigos"
        />
        </section>
        <p className="odash-demo-note">
          Las novedades usan datos de demostración: la API aún no expone noticias.
          Promociones y códigos salen de la API de tu sede.
        </p>
      </div>

      {dashboard.role.owner && checklistVenueId ? (
        <FirstAccessChecklist
          steps={checklist.steps}
          done={checklist.done}
          total={checklist.total}
          pending={checklist.pending}
          failed={checklist.failed}
          dismissed={checklist.dismissed}
          onDismiss={checklist.dismiss}
          onRestore={checklist.restore}
        />
      ) : null}


      <div className="odash-row">
        <section className="dash-card odash-panel" aria-labelledby="venues-title">
          <div className="dash-card-head odash-panel-head">
            <h2 id="venues-title">
              <StoreGlyph /> Mis establecimientos
            </h2>
            <Link to="/panel/establecimientos">Ver todos ›</Link>
          </div>
          {dashboard.pending ? (
            <p className="odash-muted" role="status">
              Cargando tus establecimientos…
            </p>
          ) : null}
          {!dashboard.pending && !dashboard.hasVenues ? (
            <p className="odash-muted">
              Tu cuenta aún no administra establecimientos activos.
            </p>
          ) : null}
          {dashboard.hasVenues ? (
            <div className="odash-venues">
              {dashboard.venues.map((venue) => (
                <OwnerVenueCard key={venue.id} venue={venue} />
              ))}
              <AddVenueCard />
            </div>
          ) : null}
        </section>

        <section
          className="dash-card odash-panel odash-panel-actions"
          aria-labelledby="actions-title"
        >
          <div className="dash-card-head odash-panel-head">
            <h2 id="actions-title">
              <BoltGlyph /> Acciones rápidas
            </h2>
          </div>
          <div className="odash-actions">
            <Link className="odash-action odash-action-blue" to="/panel/noticias">
              <DocGlyph />
              <strong>Crear noticia</strong>
              <span>Comparte novedades</span>
            </Link>
            <Link className="odash-action odash-action-green" to="/panel/promociones">
              <TagGlyph />
              <strong>Crear promoción</strong>
              <span>Anuncia ofertas</span>
            </Link>
            <Link className="odash-action odash-action-violet" to="/panel/codigos">
              <TicketGlyph />
              <strong>Crear código promocional</strong>
              <span>Genera un código</span>
            </Link>
            <Link className="odash-action odash-action-teal" to="/panel/reportes">
              <ChartGlyph />
              <strong>Ver reportes</strong>
              <span>Analiza tus resultados</span>
            </Link>
          </div>
        </section>
      </div>

      <div className="odash-row">
        <section className="dash-card odash-panel" aria-labelledby="activity-title">
          <div className="dash-card-head odash-panel-head">
            <h2 id="activity-title">
              <ActivityGlyph /> Actividad reciente
            </h2>
            <Link to="/panel/reservas">Ver todas ›</Link>
          </div>
          <ActivityList state={dashboard.activityState} items={dashboard.activity} />
        </section>

        <section className="dash-card odash-panel" aria-labelledby="feed-title">
          <h2 id="feed-title" className="odash-visually-hidden">
            Noticias y promociones
          </h2>
          <div className="odash-feed-head">
            <div className="odash-tabs" role="tablist" aria-label="Novedades de tus sedes">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  ref={(node) => {
                    tabRefs.current[item.id] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`feed-tab-${item.id}`}
                  aria-selected={tab === item.id}
                  aria-controls={`feed-panel-${item.id}`}
                  tabIndex={tab === item.id ? 0 : -1}
                  className={tab === item.id ? 'is-active' : undefined}
                  onClick={() => setTab(item.id)}
                  onKeyDown={onTabKeyDown}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Link
              className="odash-feed-link"
              to={tab === 'noticias' ? '/panel/noticias' : '/panel/promociones'}
            >
              Ver todas ›
            </Link>
          </div>
          <div
            role="tabpanel"
            id="feed-panel-noticias"
            aria-labelledby="feed-tab-noticias"
            hidden={tab !== 'noticias'}
          >
            <FeedPreview
              items={newsFeed}
              icon={<NewspaperGlyph />}
              emptyTitle="Aún no hay noticias publicadas"
              emptyText="Cuando publiques una noticia, aparecerá aquí y se mostrará a los jugadores de la ciudad donde está tu establecimiento."
            />
          </div>
          <div
            role="tabpanel"
            id="feed-panel-promociones"
            aria-labelledby="feed-tab-promociones"
            hidden={tab !== 'promociones'}
          >
            <FeedPreview
              items={promotionFeed}
              icon={<TagGlyph />}
              emptyTitle="Aún no hay promociones activas"
              emptyText="Las promociones se recomendarán a los jugadores de la ciudad donde está tu establecimiento."
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function KpiCard({
  tone,
  icon,
  value,
  label,
  trend,
  to,
}: {
  tone: 'blue' | 'green' | 'violet' | 'lime';
  icon: ReactNode;
  value: string;
  label: string;
  trend?: number | null;
  to?: string;
}) {
  const body = (
    <>
      <span className={`odash-kpi-icon odash-kpi-${tone}`} aria-hidden="true">
        {icon}
      </span>
      <div className="odash-kpi-body">
        <div className="odash-kpi-value">
          <strong>{value}</strong>
          {typeof trend === 'number' ? <Trend trend={trend} /> : null}
          {to ? <span className="odash-kpi-link">Ver detalle ›</span> : null}
        </div>
        <span className="odash-kpi-label">{label}</span>
      </div>
    </>
  );

  if (to) {
    return (
      <Link className="odash-kpi" to={to}>
        {body}
      </Link>
    );
  }

  return <article className="odash-kpi">{body}</article>;
}

function Trend({ trend }: { trend: number }) {
  const className =
    trend > 0
      ? 'odash-trend is-up'
      : trend < 0
        ? 'odash-trend is-down'
        : 'odash-trend is-flat';
  return (
    <span className={className} aria-label={trendLabel(trend)}>
      {trend > 0 ? <ArrowUpGlyph /> : null}
      {trend < 0 ? <ArrowDownGlyph /> : null}
      {Math.abs(trend)}%
    </span>
  );
}

function ActivityList({
  state,
  items,
}: {
  state: 'loading' | 'error' | 'ready';
  items: ActivityItem[];
}) {
  if (state === 'loading') {
    return (
      <p className="odash-muted" role="status">
        Cargando actividad…
      </p>
    );
  }
  if (state === 'error') {
    return <p className="odash-muted">No pudimos cargar la actividad de todas tus sedes.</p>;
  }
  if (items.length === 0) {
    return <p className="odash-muted">Todavía no hay movimientos en tus sedes.</p>;
  }

  return (
    <ul className="odash-activity">
      {items.map((item) => (
        <li key={item.id}>
          <span className={`odash-dot odash-dot-${item.kind}`} aria-hidden="true">
            {item.kind === 'cancelled' ? <TagGlyph /> : <CalendarGlyph />}
          </span>
          <span className="odash-activity-body">
            <strong>{item.title}</strong>
            <small>· {item.venue}</small>
          </span>
          <time dateTime={item.at}>{formatRelativeTime(item.at)}</time>
        </li>
      ))}
    </ul>
  );
}

function FeedEmpty({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="odash-feed-empty">
      <span className="odash-feed-icon" aria-hidden="true">
        {icon}
      </span>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </div>
  );
}

function FeedPreview({
  items,
  icon,
  emptyTitle,
  emptyText,
}: {
  items: FeedItem[];
  icon: ReactNode;
  emptyTitle: string;
  emptyText: string;
}) {
  if (items.length === 0) {
    return <FeedEmpty icon={icon} title={emptyTitle} text={emptyText} />;
  }

  const item = items[0];
  return (
    <article className="odash-feed-item">
      <div className="odash-feed-media">
        {item.imageUrl ? <img src={item.imageUrl} alt="" /> : icon}
      </div>
      <div className="odash-feed-body">
        <div className="odash-feed-chips">
          <CategoryChip label={item.category} />
          <StatusPill
            tone={
              item.state === 'active'
                ? 'ok'
                : item.state === 'expired'
                  ? 'expired'
                  : 'off'
            }
          >
            {item.state === 'active'
              ? 'Activa'
              : item.state === 'expired'
                ? 'Vencida'
                : 'Inactiva'}
          </StatusPill>
        </div>
        <h3>{item.title}</h3>
        <p>{item.text}</p>
        <small>
          <CalendarGlyph />{' '}
          <span>
            {item.meta} · {item.venue}
          </span>
        </small>
      </div>
    </article>
  );
}

function figure(state: 'loading' | 'error' | 'ready', value: string): string {
  if (state === 'loading') return '…';
  if (state === 'error') return '—';
  return value;
}

function incomeValue(totals: DashboardTotals): string {
  if (totals.state !== 'ready' || !totals.income) {
    return figure(totals.state, '—');
  }
  const entries = Object.entries(totals.income);
  if (entries.length === 0) return formatMinor(0);
  if (entries.length === 1) return formatMinor(entries[0][1]);
  return entries
    .map(([currency, amount]) => `${currency} ${formatMinor(amount)}`)
    .join(' · ');
}

/* ---------- Iconos ---------- */

function base(size = 20) {
  return {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
}

function CalendarGlyph() {
  return (
    <svg {...base(18)}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M8 3.5v3M16 3.5v3M3.5 9.5h17" />
    </svg>
  );
}

function MoneyGlyph() {
  return (
    <svg {...base()}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v9M14.5 9.2c-.6-.7-1.5-1.1-2.5-1.1-1.4 0-2.5.8-2.5 1.9s1 1.7 2.5 1.9 2.5.8 2.5 1.9-1.1 1.9-2.5 1.9c-1 0-1.9-.4-2.5-1.1" />
    </svg>
  );
}

function StarGlyph() {
  return (
    <svg {...base()}>
      <path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8L12 4Z" />
    </svg>
  );
}

function TagGlyph() {
  return (
    <svg {...base(18)}>
      <path d="M4 11.6V5a1 1 0 0 1 1-1h6.6a1 1 0 0 1 .7.3l7 7a1 1 0 0 1 0 1.4l-5.6 5.6a1 1 0 0 1-1.4 0l-7-7a1 1 0 0 1-.3-.7Z" />
      <circle cx="8.5" cy="8.5" r="1.2" />
    </svg>
  );
}

function StoreGlyph() {
  return (
    <svg {...base(18)}>
      <path d="M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9Z" />
      <path d="M3.5 10 5 5h14l1.5 5" />
      <path d="M9.5 20v-5h5v5" />
    </svg>
  );
}

function BoltGlyph() {
  return (
    <svg {...base(18)}>
      <path d="m13 3-7 10h5l-1 8 7-10h-5l1-8Z" />
    </svg>
  );
}

function DocGlyph() {
  return (
    <svg {...base(24)}>
      <path d="M6 3.5h7l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z" />
      <path d="M13 3.5v5h5M8.5 13h7M8.5 16.5h7" />
    </svg>
  );
}

function TicketGlyph() {
  return (
    <svg {...base(24)}>
      <path d="M3.5 9.5V6.8a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v2.7a2.5 2.5 0 0 0 0 5v2.7a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-2.7a2.5 2.5 0 0 0 0-5Z" />
      <path d="M14 6.5v11" strokeDasharray="2.5 2.5" />
    </svg>
  );
}

function ChartGlyph() {
  return (
    <svg {...base(24)}>
      <path d="M4 19V5M4 19h16" />
      <path d="M8 16v-4M12 16V8M16 16v-6" />
    </svg>
  );
}

function ActivityGlyph() {
  return (
    <svg {...base(18)}>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <circle cx="4" cy="6" r="1" />
      <circle cx="4" cy="12" r="1" />
      <circle cx="4" cy="18" r="1" />
    </svg>
  );
}

function NewspaperGlyph() {
  return (
    <svg {...base(28)}>
      <path d="M5 4.5h11a1 1 0 0 1 1 1v14H6a1 1 0 0 1-1-1v-14Z" />
      <path d="M17 8h2a1 1 0 0 1 1 1v9.5a2 2 0 0 1-2 2H6" />
      <path d="M8 8h5M8 11.5h5M8 15h5" />
    </svg>
  );
}

function ArrowUpGlyph() {
  return (
    <svg {...base(14)}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

function ArrowDownGlyph() {
  return (
    <svg {...base(14)}>
      <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  );
}
