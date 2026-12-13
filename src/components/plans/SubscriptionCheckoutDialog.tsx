import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiMessage } from '../../api/establishments';
import {
  startPendingPayment,
  startSubscription,
  type Periodicity,
  type PlanOffer,
  type SubscriptionCheckout,
} from '../../api/subscriptions';
import { openDavipayCheckout, type DavipaySession } from '../../lib/davipayCheckout';
import { useModalFocus } from '../dashboard/useModalFocus';
import {
  periodicityName,
  planPeriodicities,
  planPriceLabel,
} from '../../lib/plans';

/**
 * Checkout de un plan de pago.
 *
 * Reglas del contrato real (`api-cu-suscripciones`):
 * - El portal no pide datos de tarjeta ni simula un cobro: la API crea la
 *   sesión y el portal abre el checkout de DaviPay con ese `sessionId`.
 * - El plan **no** se aplica al volver del proveedor: se aplica cuando el
 *   webhook firmado confirma el pago. Tras cerrar el checkout, el diálogo no
 *   afirma un cobro: pide verificar el estado contra la API.
 */
export function SubscriptionCheckoutDialog({
  establishmentId,
  plan,
  defaultPeriodicity,
  onClose,
  onVerifying,
  openCheckout,
}: {
  establishmentId: string;
  plan: PlanOffer;
  defaultPeriodicity?: Periodicity;
  onClose: () => void;
  /** Se invoca al cerrar el checkout del proveedor para refrescar el estado real. */
  onVerifying?: () => void;
  /** Inyectable en pruebas; en producción abre el checkout de DaviPay. */
  openCheckout?: (session: DavipaySession) => Promise<void>;
}) {
  const titleId = useId();
  const dialogRef = useModalFocus<HTMLDivElement>({ onEscape: onClose });
  const periodicities = planPeriodicities(plan);
  const [periodicity, setPeriodicity] = useState<Periodicity>(
    defaultPeriodicity && periodicities.includes(defaultPeriodicity)
      ? defaultPeriodicity
      : (periodicities[0] ?? 'monthly'),
  );
  const [checkout, setCheckout] = useState<SubscriptionCheckout | null>(null);
  const [providerError, setProviderError] = useState<string | null>(null);

  const start = useMutation({
    mutationFn: async () => {
      const session = await startSubscription(establishmentId, {
        planId: plan.id,
        periodicity,
      });
      await (openCheckout ?? openDavipayCheckout)(session);
      return session;
    },
    onSuccess: (session) => {
      setCheckout(session);
      setProviderError(null);
      onVerifying?.();
    },
    onError: (error) => {
      // Abrir el checkout del proveedor puede fallar aunque la API ya haya
      // creado el período pendiente: se reintenta sin declarar un cobro.
      setProviderError(
        error instanceof Error && !('status' in error)
          ? 'No se pudo abrir el checkout del proveedor. Inténtalo de nuevo.'
          : null,
      );
    },
  });

  const pendingPayment = useMutation({
    mutationFn: async () => {
      const session = await startPendingPayment(establishmentId);
      // El botón promete reabrir el checkout: sin abrirlo no hay forma de pagar.
      await (openCheckout ?? openDavipayCheckout)(session);
      return session;
    },
    onSuccess: (session) => {
      setCheckout(session);
      setProviderError(null);
      onVerifying?.();
    },
    onError: (error) => {
      // Sin período pendiente la API responde con su propio error; si lo que
      // falló fue abrir el checkout, se avisa sin declarar un cobro.
      setProviderError(
        error instanceof Error && !('status' in error)
          ? 'No se pudo abrir el checkout del proveedor. Inténtalo de nuevo.'
          : null,
      );
    },
  });

  const unsupported = periodicities.length === 0;

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="dash-modal-card plan-checkout"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-body plan-checkout-body">
          <header className="plan-checkout-head">
            <div>
              <p className="plan-checkout-kicker">Contratar plan</p>
              <h2 id={titleId}>{plan.name}</h2>
              <p className="plan-checkout-price">
                {planPriceLabel(plan, periodicity)}
              </p>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>

          {unsupported ? (
            <>
              <p className="plan-checkout-note" role="status">
                La API no publica precio para este plan: no se puede contratar
                desde el portal.
              </p>
              <div className="plan-checkout-actions">
                <button type="button" className="dash-payment-secondary" onClick={onClose}>
                  Volver
                </button>
              </div>
            </>
          ) : checkout ? (
            <>
              <p className="plan-checkout-note" role="status">
                DaviPay recibió la solicitud por{' '}
                <strong>{planPriceLabel(plan, periodicity)}</strong> (referencia{' '}
                {checkout.reference}). El plan se aplica cuando el proveedor
                confirma el pago; el portal no declara un cobro por su cuenta.
              </p>
              <div className="plan-checkout-actions">
                <button
                  type="button"
                  className="dash-lime"
                  disabled={pendingPayment.isPending}
                  onClick={() => pendingPayment.mutate()}
                >
                  {pendingPayment.isPending
                    ? 'Abriendo pago…'
                    : 'Volver a abrir el pago'}
                </button>
                <button type="button" className="dash-payment-secondary" onClick={onClose}>
                  Verificar estado
                </button>
              </div>
              {pendingPayment.isError && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(pendingPayment.error)}
                </p>
              )}
              {providerError && (
                <p className="dash-form-error" role="alert">
                  {providerError}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="plan-checkout-note">
                El cobro se completa en el checkout seguro de DaviPay. El portal
                no recibe el número de la tarjeta y no aplica el plan hasta que
                el proveedor confirma el pago.
              </p>

              <fieldset className="plan-consents">
                <legend>Periodicidad del cobro</legend>
                {periodicities.map((option) => (
                  <label key={option} className="plan-consent">
                    <input
                      type="radio"
                      name="plan-periodicity"
                      value={option}
                      checked={periodicity === option}
                      onChange={() => setPeriodicity(option)}
                    />
                    <span>
                      <strong>{periodicityName(option)}</strong>
                      <span className="plan-consent-detail">
                        {planPriceLabel(plan, option)}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {start.isError && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(start.error)}
                </p>
              )}
              {providerError && (
                <p className="dash-form-error" role="alert">
                  {providerError}
                </p>
              )}

              <div className="plan-checkout-actions">
                <button
                  type="button"
                  className="dash-lime"
                  disabled={start.isPending}
                  onClick={() => start.mutate()}
                >
                  {start.isPending ? 'Abriendo checkout…' : 'Continuar al pago'}
                </button>
                <button
                  type="button"
                  className="dash-payment-secondary"
                  disabled={start.isPending}
                  onClick={onClose}
                >
                  Cancelar
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
