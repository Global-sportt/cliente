import { billingKeys } from './billingKeys';
import { useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestForCurrentSession, shouldRetry } from '../../api/client';
import { CHARGE_STATUS_LABEL, formatBillingDate, formatPlanAmount } from '../../lib/plans';
import { chargeOutcomeUncertain } from '../../lib/subscriptionCheckout';
import type { SubscriptionChargeStatus } from '../../api/subscriptions';

const categories = {
  transfer: 'Transferencia por verificar',
  duplicate: 'Posible pago duplicado',
  refund: 'Solicitud de devolución',
  discount: 'Solicitud de descuento',
  other: 'Otra incidencia',
};
const statuses: Record<string, string> = {
  active: 'Activa',
  grace: 'En gracia',
  paused: 'Suspendida',
  expired: 'Finalizada',
  overdue: 'Gracia vencida',
  pending_payment: 'Pago pendiente',
};
type Row = {
  id: string;
  venue: string;
  paymentPeriodId?:string|null;
  plan: string;
  status: string;
  end: string | null;
  grace: string | null;
  nextChargeAt?: string | null;
  debt: string;
  currency: string;
  incident: { metadata: { category: keyof typeof categories }; createdAt: string } | null;
};
type Attempt = {
  reviews?: string[];
  statementFeeMinor?:string|null;
  canCheck?:boolean;
  method: string;
  reason: string | null;
  id: string;
  reference: string;
  status: SubscriptionChargeStatus;
  attempt: number;
  amountMinor: string;
  currency: string;
  createdAt: string;
};
type Metrics = {
  settlement?:{gross:string;fees:string;net:string;missing:number};
  arr: string;
  mrr: string;
  arpu: string | null;
  count: number;
  debt: string;
  trends?: Array<{
    month: string;
    opening: number;
    cancelled: number;
    eligible: number;
    converted: number;
  }>;
  history: Array<{
    month: string;
    renewals: number;
    renewed: number;
    rejected: number;
    recovered: number;
    retried: number;
    retryPaid: number;
    collected: string;
  }>;
};
type Page<T> = { rows: T[]; next: string | null };
const ratio = (n: number, d: number) => (d ? Math.round((n / d) * 100) + '%' : '—');
const amount = (value: string, currency: string) =>
  currency === 'COP' ? formatPlanAmount(value) : value + ' ' + currency;
const cursor = (after: string) => (after ? '?after=' + encodeURIComponent(after) : '');

export function billingCsv(rows: Row[]) {
  const cell = (value: string) =>
    '"' +
    (/^[\s\u0000-\u001f]*[=+@-]/.test(value) ? "'" : '') +
    value.replace(/"/g, '""').replace(/[\r\n\t]/g, ' ') +
    '"';
  return [
    ['Sede', 'Plan', 'Estado', 'Fin', 'Fin de gracia', 'Cartera', 'Moneda'],
    ...rows.map((r) => [
      r.venue,
      r.plan,
      statuses[r.status] ?? r.status,
      r.end ?? '',
      r.grace ?? '',
      r.debt,
      r.currency,
    ]),
  ]
    .map((row) => row.map(cell).join(';'))
    .join('\r\n');
}

export function BillingPanel() {
  const [open, setOpen] = useState(false);
  // Mientras se registra una incidencia (envío o relectura posterior) el informe
  // no se desmonta: al volver a montarlo se perdería el envío en curso y la
  // misma incidencia podría registrarse dos veces. Tampoco se desmonta cuando el
  // registro quedó sin confirmar y la relectura de la cartera no pudo aclararlo,
  // porque el estado de incertidumbre se perdería con el informe.
  const incidentPending = useIsMutating({ mutationKey: billingKeys.incidents }) > 0;
  const [unchecked, setUnchecked] = useState(false);
  const blocked = incidentPending || unchecked;
  return (
    <div className="dash-card billing-tools" id="cartera">
      <button type="button" aria-expanded={open} disabled={blocked} onClick={() => setOpen(!open)}>
        {open ? 'Ocultar facturación' : 'Consultar facturación'}
      </button>
      {open && <BillingReport blocked={blocked} unchecked={unchecked} setUnchecked={setUnchecked} />}
    </div>
  );
}

function BillingReport({ blocked, unchecked, setUnchecked }: {
  blocked: boolean;
  unchecked: boolean;
  setUnchecked: (value: boolean) => void;
}) {
  const [after, setAfter] = useState('');
  const [selected, select] = useState('');
  const query = useQuery({
    queryKey: billingKeys.portfolio(after),
    gcTime: 0,
    retry: shouldRetry,
    queryFn: () => requestForCurrentSession<Page<Row>>('/admin/billing' + cursor(after)),
  });
  const { data: m, error } = useQuery({
    queryKey: billingKeys.metrics,
    gcTime: 0,
    retry: shouldRetry,
    queryFn: () => requestForCurrentSession<Metrics>('/admin/billing/metrics'),
  });
  const change = (id: string) => {
    select('');
    setAfter(id);
  };
  return (
    <>
      <h3>Suscripciones y cartera</h3>
      {(query.error || error) && <p role="alert">No se pudo consultar toda la facturación.</p>}
      {m && (
        <>
          <p>
            {m.count} sedes de pago activas · Ingreso mensual recurrente {formatPlanAmount(m.mrr)}
            {' · '}Anual {formatPlanAmount(m.arr)} · Promedio por sede{' '}
            {m.arpu ? formatPlanAmount(m.arpu) : '—'}
            {' · '}Cartera {formatPlanAmount(m.debt)} COP
          </p>
          {m.settlement && <p>Pagos con extracto · Bruto {formatPlanAmount(m.settlement.gross)}
            {' · '}Comisiones {formatPlanAmount(m.settlement.fees)} · Neto {formatPlanAmount(m.settlement.net)}
            {' · '}Pagos excluidos por falta de comisión {m.settlement.missing}</p>}
          <details>
            <summary>Indicadores por mes de vencimiento</summary>
            {m.history.map((h) => (
              <p key={h.month}>
                {h.month} · Períodos pagados {formatPlanAmount(h.collected)}
                {' · '}Renovación {ratio(h.renewed, h.renewals)} · Recuperación{' '}
                {ratio(h.recovered, h.rejected)}
                {' · '}Éxito de reintentos {ratio(h.retryPaid, h.retried)}
              </p>
            ))}
            <h4>Contratos pagados al inicio del mes</h4>
            {m.trends
              ?.filter((t) => t.opening > 0)
              .map((t) => (
                <p key={t.month}>
                  {t.month} · {t.opening} sedes · Cancelación {ratio(t.cancelled, t.opening)} ·
                  Conversión de planes cortos a anuales {ratio(t.converted, t.eligible)}
                </p>
              ))}
          </details>
        </>
      )}
      {query.isPending && <p>Cargando suscripciones…</p>}
      {query.data && (
        <>
          <a
            download="cartera.csv"
            href={
              'data:text/csv;charset=utf-8,%EF%BB%BF' +
              encodeURIComponent(billingCsv(query.data.rows))
            }
          >
            Descargar esta página en CSV
          </a>
          {!query.data.rows.length && <p>Sin suscripciones.</p>}
          {query.data.rows.map((row) => (
            <article key={row.id}>
              <h4>
                {row.venue} · {row.plan} · {statuses[row.status]}
              </h4>
              <p>
                Vencimiento {formatBillingDate(row.end)} · Saldo {amount(row.debt, row.currency)}
                {row.nextChargeAt &&
                  !row.grace &&
                  row.status === 'active' &&
                  ' · Próxima renovación ' + formatBillingDate(row.nextChargeAt)}
                {row.grace && ' · Fin de gracia ' + formatBillingDate(row.grace)}
              </p>
              {row.paymentPeriodId && row.debt !== '0' && (
                <label>
                  Enlace de pago del período pendiente
                  <input
                    readOnly
                    value={new URL('/panel/planes?periodId='+encodeURIComponent(row.paymentPeriodId), window.location.origin).href}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </label>
              )}
              {row.incident && (
                <p>
                  Última incidencia · {categories[row.incident.metadata.category]} ·{' '}
                  {formatBillingDate(row.incident.createdAt)}
                </p>
              )}
              <button
                type="button"
                disabled={blocked}
                onClick={() => select(selected === row.id ? '' : row.id)}
              >
                {selected === row.id ? 'Cerrar' : 'Ver intentos y reportar incidencia'}
              </button>
              {selected === row.id && (
                <Attempts
                  id={row.id}
                  // Devuelve si la relectura confirmó el estado real de la cartera.
                  refresh={async () => !(await query.refetch()).error}
                  unchecked={unchecked}
                  setUnchecked={setUnchecked}
                />
              )}
            </article>
          ))}
          {after && (
            <button type="button" disabled={blocked} onClick={() => change('')}>
              Volver al inicio
            </button>
          )}
          {query.data.next && (
            <button type="button" disabled={blocked} onClick={() => change(query.data.next!)}>
              Siguiente página
            </button>
          )}
        </>
      )}
    </>
  );
}

function Attempts({ id, refresh, unchecked, setUnchecked }: {
  id: string;
  refresh: () => Promise<boolean>;
  unchecked: boolean;
  setUnchecked: (value: boolean) => void;
}) {
  const [after, setAfter] = useState('');
  const [category, setCategory] = useState('');
  const base = '/admin/billing/' + id;
  const query = useQuery({
    queryKey: billingKeys.attempts(id, after),
    gcTime: 0,
    retry: shouldRetry,
    queryFn: () => requestForCurrentSession<Page<Attempt>>(base + '/attempts' + cursor(after)),
  });
  const report = useMutation({
    mutationKey: billingKeys.incident(id),
    mutationFn: () =>
      requestForCurrentSession(base + '/incidents', { method: 'POST', data: { category } }),
    onSuccess: () => {
      setCategory('');
      setUnchecked(false);
      // Se devuelve la relectura para que la mutación siga pendiente —y el botón
      // deshabilitado— hasta que el estado real esté actualizado.
      return refresh();
    },
    onError: async (error) => {
      // Sin respuesta (red, timeout, 5xx) la incidencia pudo quedar registrada:
      // se relee el estado real en lugar de pedir a la persona que lo verifique.
      // La promesa se devuelve: mientras la relectura siga en curso el envío
      // continúa pendiente y no se reenvía la incidencia con datos viejos.
      if (!chargeOutcomeUncertain(error)) return;
      // Si la relectura tampoco responde, el estado sigue siendo desconocido:
      // se bloquea otro envío hasta que una lectura lo confirme.
      setUnchecked(!(await refresh()));
    },
  });
  const blocked = report.isPending || unchecked;
  return (
    <>
      {query.error && <p role="alert">No se pudieron consultar los intentos.</p>}
      {query.data?.rows.map((a) => (
        <div key={a.id}>
          {formatBillingDate(a.createdAt)} · Intento {a.attempt}
          {' · '}
          {CHARGE_STATUS_LABEL[a.status]} · {amount(a.amountMinor, a.currency)} · {a.reference} ·{' '}
          {a.method} {a.reason}
          {['paid','paid_unmatched'].includes(a.status) && <ChargeReview attempt={a}/>}
          {(a.canCheck || (a.status==='paid' && a.currency==='COP')) &&
            <AttemptAction key={a.status+'-'+a.statementFeeMinor} attempt={a}/>}
        </div>
      ))}
      {query.data?.next && (
        <button type="button" onClick={() => setAfter(query.data.next!)}>
          Intentos anteriores
        </button>
      )}
      <label>
        Incidencia{' '}
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            report.reset();
          }}
          disabled={blocked}
        >
          <option value="">Selecciona el motivo</option>
          {Object.entries(categories).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!category || blocked}
        onClick={() => report.mutate()}
      >
        Registrar incidencia
      </button>
      {report.isSuccess && <p role="status">Incidencia registrada. El saldo se mantiene.</p>}
      {report.error && (
        <p role="alert">
          {unchecked
            ? 'No se pudo confirmar el registro ni releer la cartera. Revisa la última incidencia antes de reintentar.'
            : 'No se pudo confirmar el registro. Verifica la última incidencia.'}
        </p>
      )}
      {unchecked && (
        <button type="button" onClick={() => void refresh().then((ok) => setUnchecked(!ok))}>
          Releer cartera
        </button>
      )}
    </>
  );
}

function ChargeReview({attempt}: {attempt: Attempt}) {
  const client = useQueryClient();
  const report = useMutation({
    mutationFn: (category: 'duplicate' | 'refund') =>
      requestForCurrentSession('/admin/billing/attempts/' + attempt.id + '/reviews',
        {method: 'POST', data: {category}}),
    retry: false,
    onSuccess: () => Promise.all(billingKeys.reports.map(queryKey => client.invalidateQueries({queryKey}))),
    onError: (error) => {
      // Misma duda que al registrar una incidencia: si la respuesta se perdió,
      // la revisión pudo quedar guardada. Se relee antes de ofrecer reintentar.
      if (!chargeOutcomeUncertain(error)) return;
      return Promise.all(billingKeys.reports.map(queryKey => client.invalidateQueries({queryKey})));
    },
  });
  return <details>
    <summary>Revisar pago</summary>
    <p>Solo registra la incidencia. El saldo se mantiene y no se devuelve dinero.</p>
    {(['duplicate', 'refund'] as const).map(category => {
      const label = category === 'duplicate' ? 'Posible duplicado' : 'Solicitud de devolución';
      return attempt.reviews?.includes(category)
        ? <p key={category}>{label} · Registrado</p>
        : <button type="button" key={category} disabled={report.isPending}
            onClick={() => report.mutate(category)}>{label}</button>;
    })}
    {report.isError && <p role="alert">No se pudo registrar la incidencia del pago.</p>}
  </details>;
}

function AttemptAction({attempt:a}:{attempt:Attempt}) {
  const [value,setValue]=useState('');
  const client=useQueryClient();
  const valid=a.canCheck ? /^[a-zA-Z0-9_-]{1,80}$/.test(value) :
    /^(0|[1-9][0-9]{0,17})$/.test(value) && BigInt(value)<=BigInt(a.amountMinor);
  const action=useMutation({
    mutationFn:()=>requestForCurrentSession<{result?:string}>(
      '/admin/billing/attempts/'+a.id+(a.canCheck?'/check':'/fee'),
      {method:'POST',data:a.canCheck?{providerRef:value}:{amount:value,previous:a.statementFeeMinor??null}}),
    retry:false,
    onSettled:()=>Promise.all(
      billingKeys.reports.map(queryKey=>client.invalidateQueries({queryKey})),
    ),
  });
  return <details>
    <summary>{a.canCheck?'Verificar pago sin confirmación':a.statementFeeMinor==null?'Registrar comisión del extracto':
      'Comisión registrada '+formatPlanAmount(a.statementFeeMinor)}</summary>
    {!a.canCheck && <p>Usa pesos enteros del extracto, sin puntos ni centavos. Por ejemplo, 1200 equivale a $ 1.200 COP.</p>}
    <label>{a.canCheck?'Referencia de DaviPay':'Comisión en pesos colombianos'}
      <input value={value} onChange={e=>{setValue(e.target.value.trim());action.reset();}}
        autoComplete="off" disabled={action.isPending} maxLength={a.canCheck?80:18}/>
    </label>
    <button type="button" disabled={!valid || action.isPending} onClick={()=>{
      if(a.canCheck || window.confirm('¿Registrar '+formatPlanAmount(value)+' de comisión para '+a.reference+' sin modificar el saldo?'))
        action.mutate();
    }}>{a.canCheck?'Consultar y aplicar si coincide':'Guardar comisión'}</button>
    {action.isSuccess && <p role="status">{!a.canCheck?'Comisión guardada.':
      action.data.result==='processed'?'Transacción procesada.':
      action.data.result==='mismatch'?'El pago requiere revisión. Comprueba la referencia y el importe.':
      'DaviPay no confirmó el pago. El saldo sigue igual.'}</p>}
    {action.error && <p role="alert">No se pudo completar la operación. Actualiza los intentos antes de repetirla.</p>}
  </details>;
}
