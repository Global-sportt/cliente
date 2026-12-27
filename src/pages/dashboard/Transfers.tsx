import { billingKeys } from './billingKeys';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestForCurrentSession } from '../../api/client';
import { reportTransfer, type SubscriptionPeriod } from '../../api/subscriptions';
import { formatBillingDate, formatPlanAmount } from '../../lib/plans';

export function ReportTransfer({
  venue,
  period,
  refresh,
  destination,
  expanded,
}: {
  expanded?: boolean;
  destination?: string;
  venue: string;
  period: SubscriptionPeriod;
  refresh: () => void;
}) {
  const [reference, setReference] = useState('');
  const send = useMutation({
    mutationKey: billingKeys.transferReport(period.id),
    mutationFn: () => reportTransfer(venue, period.id, reference.trim()),
    retry: false,
    onError: () => refresh(),
    onSuccess: () => {
      setReference('');
      return refresh();
    },
  });
  if (period.transferStatus === 'pending' || (send.isSuccess && !period.transferStatus)) {
    return (
      <p role="status">
        Transferencia reportada. El Maestro verificará el ingreso. Evita pagar de nuevo.
      </p>
    );
  }
  return (
    <details className="plan-checkout-note transfer-form" open={expanded || undefined}>
      <summary>Reportar transferencia o pago por llave</summary>
      {period.transferStatus === 'rejected' && (
        <p role="alert">
          El Maestro rechazó el reporte anterior. Verifica la referencia antes de continuar.
        </p>
      )}
      {!destination && <p>La sede aún no tiene un destino de transferencia publicado. Si ya pagaste, puedes reportar la referencia.</p>}
      {destination && (
        <p>
          Destino de la transferencia <strong>{destination}</strong>
        </p>
      )}
      <p>
        Si ya transferiste {formatPlanAmount(period.amountMinor)} por fuera de PSE, registra el
        identificador del movimiento. El plan se activa cuando el Maestro verifique el ingreso.
        Nunca ingreses tarjetas, cuentas, claves ni códigos de seguridad.
      </p>
      <label>
        Referencia bancaria{' '}
        <input
          autoComplete="off"
          value={reference}
          maxLength={48}
          onChange={(e) => setReference(e.target.value)}
          disabled={send.isPending}
        />
      </label>
      <button
        type="button"
        disabled={send.isPending || !/^(?![0-9]{13,19}$)[a-zA-Z0-9]{4,48}$/.test(reference.trim())}
        onClick={() => send.mutate()}
      >
        Enviar reporte al Maestro
      </button>
      {send.error && (
        <p role="alert">
          No se pudo confirmar el reporte. Actualiza el estado antes de volver a intentarlo.
        </p>
      )}
    </details>
  );
}

type Transfer = {
  id: string;
  venue: string;
  periodStatus: string;
  bankReference: string;
  amountMinor: string;
  startsAt: string;
  createdAt: string;
};
const base = '/admin/billing/transfers';
export function MasterTransfers() {
  const client = useQueryClient();
  const pending = useQuery({
    queryKey: billingKeys.transfers,
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
    queryFn: () => requestForCurrentSession<Transfer[]>(base),
  });
  const [verified, setVerified] = useState('');
  const decision = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      requestForCurrentSession(base + '/' + id + '/decision', {
        method: 'POST',
        data: { approve },
      }),
    retry: false,
    onSettled: () => {
      setVerified('');
      for (const queryKey of [billingKeys.transfers, ...billingKeys.reports]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
  return (
    <section className="dash-card billing-tools" id="transferencias" aria-label="Avisos de transferencias">
      <h3>Transferencias por verificar {pending.data ? '(' + pending.data.length + ')' : ''}</h3>
      {pending.error && <p role="alert">No se pudieron actualizar los reportes de pago.</p>}
      {decision.error && (
        <p role="alert">
          No se pudo confirmar la decisión. Revisa si ya se pagó el período o si hay otra
          transacción en curso.
        </p>
      )}
      {decision.isSuccess && (
        <p role="status">
          {decision.variables.approve ? 'Transferencia aplicada al período.' : 'Reporte rechazado.'}
        </p>
      )}
      {Array.isArray(pending.data) &&
        pending.data.map((row) => (
          <article key={row.id}>
            <h4>
              {row.venue} · {formatPlanAmount(row.amountMinor)} · {formatBillingDate(row.startsAt)}
            </h4>
            <p>
              Referencia bancaria <strong>{row.bankReference}</strong> · Reportado el{' '}
              {formatBillingDate(row.createdAt)}
            </p>
            {['pending', 'failed'].includes(row.periodStatus) ? (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={verified === row.id}
                    onChange={(e) => setVerified(e.target.checked ? row.id : '')}
                  />{' '}
                  Verifiqué el ingreso, el importe y la referencia en el banco.
                </label>
                <button
                  type="button"
                  disabled={verified !== row.id || decision.isPending || pending.isError}
                  onClick={() => decision.mutate({ id: row.id, approve: true })}
                >
                  Aprobar y aplicar pago
                </button>
              </>
            ) : (
              <p>
                El período ya cerró. Revisa si hubo un pago duplicado antes de cerrar este reporte.
              </p>
            )}
            <button
              type="button"
              disabled={decision.isPending || pending.isError}
              onClick={() => {
                if (
                  window.confirm('¿Rechazar el reporte de ' + row.venue + ' sin aplicar el pago?')
                )
                  decision.mutate({ id: row.id, approve: false });
              }}
            >
              Rechazar reporte
            </button>
          </article>
        ))}
    </section>
  );
}
