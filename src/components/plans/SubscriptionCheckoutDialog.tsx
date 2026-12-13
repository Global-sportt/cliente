import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiMessage } from '../../api/establishments';
import {
  startSubscriptionCheckout,
  type PlanCatalog,
  type PlanOffer,
  type VenueSubscription,
} from '../../api/subscriptions';
import { useModalFocus } from '../dashboard/useModalFocus';
import {
  acceptedConsents,
  consentOptions,
  maskedPaymentMethodLabel,
  planPriceLabel,
} from '../../lib/plans';

/**
 * Checkout del cambio de plan.
 *
 * Reglas del bloque:
 * - Solo se abre si la API declara el checkout soportado; si no, se explica y
 *   no se captura nada.
 * - Cada consentimiento (guardar tarjeta, cobro automático) es una casilla
 *   aparte y solo aparece si la API lo soporta. El cobro automático se presenta
 *   como revocable.
 * - El portal no pide datos de tarjeta: redirige al checkout hospedado. La
 *   tarjeta guardada se muestra enmascarada (marca + últimos cuatro dígitos).
 */
export function SubscriptionCheckoutDialog({
  establishmentId,
  plan,
  catalog,
  subscription,
  onClose,
  redirect,
}: {
  establishmentId: string;
  plan: PlanOffer;
  catalog: PlanCatalog;
  subscription: VenueSubscription | null;
  onClose: () => void;
  /** Inyectable en pruebas; en producción navega al checkout hospedado. */
  redirect?: (url: string) => void;
}) {
  const titleId = useId();
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const dialogRef = useModalFocus<HTMLDivElement>({ onEscape: onClose });

  const support = catalog.checkout.consents;
  const options = consentOptions(support);
  const maskedCard = maskedPaymentMethodLabel(subscription?.paymentMethod ?? null);

  const start = useMutation({
    mutationFn: () =>
      startSubscriptionCheckout(establishmentId, {
        planId: plan.id,
        consents: acceptedConsents(support, selected),
      }),
    onSuccess: ({ checkoutUrl }) => {
      (redirect ?? ((url: string) => window.location.assign(url)))(checkoutUrl);
    },
  });

  const supported = catalog.checkout.supported;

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
              <p className="plan-checkout-kicker">Cambio de plan</p>
              <h2 id={titleId}>{plan.name}</h2>
              <p className="plan-checkout-price">{planPriceLabel(plan)}</p>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>

          {!supported ? (
            <>
              <p className="plan-checkout-note" role="status">
                La API todavía no habilitó el checkout de suscripciones. No se
                capturan datos ni se realiza ningún cobro desde el portal.
              </p>
              <div className="plan-checkout-actions">
                <button type="button" className="dash-payment-secondary" onClick={onClose}>
                  Volver
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="plan-checkout-note">
                El pago se completa en el checkout seguro de la pasarela. El
                portal no recibe el número de la tarjeta.
              </p>

              {maskedCard && (
                <p className="plan-checkout-card">
                  <span aria-hidden="true">💳</span> Tarjeta actual:{' '}
                  <strong>{maskedCard}</strong>
                </p>
              )}

              {options.length > 0 ? (
                <fieldset className="plan-consents">
                  <legend>Consentimientos</legend>
                  {options.map((option) => (
                    <label key={option.id} className="plan-consent">
                      <input
                        type="checkbox"
                        checked={selected[option.id] === true}
                        onChange={(event) =>
                          setSelected((current) => ({
                            ...current,
                            [option.id]: event.target.checked,
                          }))
                        }
                      />
                      <span>
                        <strong>{option.label}</strong>
                        <span className="plan-consent-detail">{option.detail}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <p className="plan-checkout-note">
                  La API no requiere consentimientos adicionales para este cobro.
                </p>
              )}

              {start.isError && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(start.error)}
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
