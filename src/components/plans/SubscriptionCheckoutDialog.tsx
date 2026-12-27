import { useEffect, useId, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiMessage } from '../../api/establishments';
import { currentSessionVersion } from '../../api/client';
import {
  startPendingPayment,
  startSubscription,
  type Periodicity,
  type PlanOffer,
  type SubscriptionCheckout,
} from '../../api/subscriptions';
import {
  openDavipayCheckout,
  type DavipayOpenOptions,
  type DavipaySession,
} from '../../lib/davipayCheckout';
import { useModalFocus } from '../dashboard/useModalFocus';
import {
  chargeOutcomeUncertain,
  checkoutFingerprint,
  classifyPendingPayment,
  periodKeyLabel,
  sessionPeriodKey,
  type CheckoutFingerprint,
  type PendingPaymentCheck,
} from '../../lib/subscriptionCheckout';
import {
  formatPlanAmount,
  periodicityName,
  planPeriodicities,
  planPriceLabel,
} from '../../lib/plans';

const OPEN_FAILED =
  'No se pudo abrir el checkout del proveedor. Inténtalo de nuevo.';

const BLOCKED_NOTE =
  'No pudimos verificar el estado de tu suscripción: no enviamos ninguna solicitud de pago. Verifica el estado antes de continuar.';

/**
 * Apertura real del proveedor: `openDavipayCheckout` recibe el modo por posición
 * y las opciones (la identidad de la sesión) al final.
 */
const openProviderCheckout = (
  session: DavipaySession,
  options: DavipayOpenOptions,
) => openDavipayCheckout(session, 'onpage', options);

/**
 * Checkout de un plan de pago.
 *
 * Reglas del contrato real (`api-cu-suscripciones`):
 * - El portal no pide datos de tarjeta ni simula un cobro: la API crea la
 *   sesión y el portal abre el checkout de DaviPay con ese `sessionId`.
 * - La sesión se conserva **antes** de abrir el SDK. Si la apertura falla, el
 *   alta ya existe y reintentar reabre el pago pendiente con `payment-session`;
 *   nunca se repite el POST de alta (la API responde 409).
 * - Reabrir un pago coteja período, referencia e importe con la sesión que la
 *   persona ya vio. Si cambió o no se puede comparar, se muestran los datos
 *   nuevos y se exige confirmación explícita antes de abrir el SDK.
 * - El plan **no** se aplica al volver del proveedor: se aplica cuando el
 *   webhook firmado confirma el pago. Cerrar el checkout no declara un cobro.
 */
export function SubscriptionCheckoutDialog({
  establishmentId,
  plan,
  defaultPeriodicity,
  onTransfer,
  paymentBlocked = false,
  lastReadCount = 0,
  onClose,
  onVerifying,
  onVerify,
  openCheckout,
}: {
  establishmentId: string;
  plan: PlanOffer;
  defaultPeriodicity?: Periodicity;
  onTransfer?: () => void;
  /** Con el estado de la suscripción sin verificar no se permite pagar. */
  paymentBlocked?: boolean;
  /**
   * Contador de lecturas exitosas del estado de la suscripción
   * (`dataUpdateCount`). Retomar un pago tras perder una respuesta exige una
   * lectura posterior a la del fallo: sin lectura nueva no se repite el POST.
   */
  lastReadCount?: number;
  onClose: () => void;
  /** Se invoca al cerrar el checkout del proveedor para refrescar el estado real. */
  onVerifying?: () => void;
  /** Vuelve a consultar el estado sin enviar ninguna solicitud de pago. */
  onVerify?: () => void;
  /** Inyectable en pruebas; en producción abre el checkout de DaviPay. */
  openCheckout?: (
    session: SubscriptionCheckout,
    options: DavipayOpenOptions,
  ) => Promise<boolean | void>;
}) {
  const titleId = useId();
  const periodicities = planPeriodicities(plan);
  const [periodicity, setPeriodicity] = useState<Periodicity>(
    defaultPeriodicity && periodicities.includes(defaultPeriodicity)
      ? defaultPeriodicity
      : (periodicities[0] ?? 'monthly'),
  );
  const [checkout, setCheckout] = useState<SubscriptionCheckout | null>(null);
  const [shownFingerprint, setShownFingerprint] =
    useState<CheckoutFingerprint | null>(null);
  const [changedPayment, setChangedPayment] = useState<{
    session: SubscriptionCheckout;
    verdict: PendingPaymentCheck;
    /** Llegó después de una respuesta perdida: se confirma a mano siempre. */
    retaken?: boolean;
  } | null>(null);
  const [opening, setOpening] = useState(false);
  const [providerError, setProviderError] = useState<string | null>(null);
  /**
   * El alta no devolvió respuesta (red, timeout, 5xx): la API pudo crearla. No
   * se repite el POST a ciegas; se reconcilia y el pago se retoma por la sesión
   * del período pendiente.
   */
  const [reconciling, setReconciling] = useState(false);
  /**
   * Retomar el pago tampoco se repite a ciegas: aquí se guarda el contador de
   * lecturas que había cuando la respuesta se perdió. El POST vuelve a estar
   * disponible solo cuando llega una lectura **posterior y exitosa**.
   */
  const [reopenReads, setReopenReads] = useState<number | null>(null);
  /**
   * Cerrar el diálogo mientras la API o el SDK siguen en curso no debe abrir
   * un checkout que la persona ya descartó.
   */
  const closed = useRef(false);
  useEffect(() => {
    // StrictMode monta, desmonta y vuelve a montar: sin restablecer la marca el
    // diálogo quedaría "cerrado" para siempre y no abriría ningún checkout.
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  /**
   * Versión de sesión con la que se abrió el diálogo. Cada apertura —el alta,
   * el reintento y el pago pendiente— la compara antes de tocar el SDK: un
   * logout o un cambio de cuenta no puede abrir un checkout a nombre de nadie.
   */
  const identityAtOpen = useRef(currentSessionVersion());
  const sessionStillCurrent = () =>
    currentSessionVersion() === identityAtOpen.current;

  const openSession = async (target: SubscriptionCheckout) => {
    if (closed.current || paymentBlocked) return false;
    if (!sessionStillCurrent()) return false;
    setOpening(true);
    setProviderError(null);
    try {
      const opened = await (openCheckout ?? openProviderCheckout)(target, {
        // Cerrar el diálogo durante la carga también invalida la identidad: el
        // SDK no debe abrir un cobro que la persona ya descartó.
        identity: () => !closed.current && sessionStillCurrent(),
      });
      // Cerrar el diálogo o terminar la sesión mientras el SDK está abierto no
      // abre un cobro que la persona ya descartó ni anuncia nada.
      if (closed.current || !sessionStillCurrent()) return false;
      if (opened === false) return false;
      // El checkout resolvió (pago o cierre): no se anuncia un cobro, se deja
      // el estado en verificación contra la API.
      setChangedPayment(null);
      onVerifying?.();
      return true;
    } catch {
      if (!closed.current) setProviderError(OPEN_FAILED);
      return false;
    } finally {
      if (!closed.current) setOpening(false);
    }
  };

  const start = useMutation({
    mutationFn: (_method: "gateway" | "transfer") =>
      startSubscription(establishmentId, { planId: plan.id, periodicity }),
    onSuccess: (session, method) => {
      if (method === 'transfer') {
        // El período ya existe: aunque el diálogo se haya cerrado mientras la
        // API respondía, el padre debe releer la suscripción para no seguir
        // ofreciendo otra contratación. Navegar y hacer scroll solo vale con
        // el diálogo abierto y la misma sesión vigente.
        if (!sessionStillCurrent()) return;
        onVerify?.();
        if (!closed.current) onTransfer?.();
        return;
      }
      // Guarda la sesión antes de abrir el SDK: si la apertura falla, el alta
      // ya existe y reintentar no debe volver a crearla.
      setCheckout(session);
      setShownFingerprint(checkoutFingerprint(session));
      setChangedPayment(null);
      setReconciling(false);
      void openSession(session);
    },
    onError: (error) => {
      setChangedPayment(null);
      // Un 4xx es la negativa legítima del contrato: se muestra y no se
      // reconcilia. Sin respuesta (red, timeout, 5xx) el alta pudo registrarse:
      // se refresca el estado y no se ofrece repetir el POST a ciegas.
      if (!chargeOutcomeUncertain(error)) return;
      setReconciling(true);
      onVerify?.();
    },
  });

  const reopen = useMutation({
    mutationFn: () => startPendingPayment(establishmentId),
    onSuccess: (session) => {
      const verdict = classifyPendingPayment(
        shownFingerprint,
        checkoutFingerprint(session),
      );
      // Tras una respuesta perdida la sesión se confirma a mano aunque los datos
      // coincidan: la que se mostró antes pudo quedar desfasada.
      const retaken = reopenReads !== null;
      setReopenReads(null);
      if (verdict === 'same' && !retaken) {
        setCheckout(session);
        setShownFingerprint(checkoutFingerprint(session));
        setReconciling(false);
        void openSession(session);
        return;
      }
      // Distinto, desconocido o retomado tras un fallo: se muestran los datos
      // reales y no se envía nada al SDK hasta la confirmación explícita.
      setChangedPayment({ session, verdict, retaken });
      setProviderError(null);
    },
    onError: (error) => {
      // Un 4xx es la negativa legítima del contrato: su mensaje se muestra tal
      // cual y no se reconcilia nada.
      if (!chargeOutcomeUncertain(error)) {
        setReopenReads(null);
        return;
      }
      // Sin respuesta, el POST pudo aplicarse: se bloquea repetirlo hasta que
      // una lectura nueva y exitosa confirme el estado.
      setReopenReads(lastReadCount);
      setProviderError(null);
      onVerify?.();
    },
  });

  /**
   * Repetir el POST del pago pendiente exige una lectura del estado posterior al
   * fallo: mientras no llegue —o si falla— el botón queda deshabilitado.
   */
  const reopenUnlocked =
    reopenReads === null || lastReadCount > reopenReads;

  /** Única entrada del reintento: nada se reenvía sin estado verificado. */
  const retake = () => {
    if (paymentBlocked || !reopenUnlocked) return;
    reopen.mutate();
  };

  const confirmChanged = () => {
    if (!changedPayment) return;
    const { session } = changedPayment;
    setCheckout(session);
    setShownFingerprint(checkoutFingerprint(session));
    setChangedPayment(null);
    // La confirmación explícita cierra la reconciliación: el alta dejó de ser
    // incierta y la apertura ya lleva los datos que la persona aceptó.
    setReconciling(false);
    void openSession(session);
  };

  /**
   * Cerrar con una sesión creada —o con un alta incierta— no puede dejar «Mi
   * plan» con el estado anterior: se refresca la suscripción antes de cerrar.
   * Escape pasa por aquí por la misma razón.
   */
  const closeDialog = () => {
    if (checkout || reconciling || changedPayment || start.isSuccess) onVerify?.();
    onClose();
  };

  const dialogRef = useModalFocus<HTMLDivElement>({ onEscape: closeDialog });

  const unsupported = periodicities.length === 0;
  const busy = start.isPending || reopen.isPending || opening;

  /**
   * Pago pendiente que la API devolvió al retomarlo —también cuando el alta se
   * quedó sin respuesta—: se muestran la referencia, el importe y el período
   * reales de esa sesión y no se entrega nada al SDK hasta que la persona lo
   * confirme. La API no publica el período, así que se dice «sin confirmar» en
   * vez de reutilizar fechas de una consulta anterior.
   */
  const confirmation = changedPayment && (
    <div className="plan-checkout-note" role="alert">
      <p>
        {changedPayment.retaken
          ? 'No recibimos la respuesta cuando retomaste el pago: esta es la sesión que publica la API ahora. Revisa sus datos antes de continuar.'
          : changedPayment.verdict === 'changed'
            ? 'El pago pendiente cambió respecto al que viste: revisa los datos nuevos antes de continuar.'
            : 'No pudimos comparar este pago con el anterior: revisa los datos antes de continuar.'}{' '}
        Referencia nueva{' '}
        <strong>{changedPayment.session.reference}</strong>, importe{' '}
        <strong>{formatPlanAmount(changedPayment.session.amountMinor)}</strong>{' '}
        ({periodKeyLabel(sessionPeriodKey(changedPayment.session))}). No abrimos
        el checkout hasta que lo confirmes.
      </p>
      <div className="plan-checkout-actions">
        <button
          type="button"
          className="dash-lime"
          disabled={busy || paymentBlocked}
          onClick={confirmChanged}
        >
          {opening ? 'Abriendo pago…' : 'Confirmar y abrir el pago'}
        </button>
        <button
          type="button"
          className="dash-payment-secondary"
          disabled={busy}
          onClick={closeDialog}
        >
          Cancelar
        </button>
      </div>
    </div>
  );

  return (
    <div className="dash-modal" role="presentation" onClick={closeDialog}>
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
                {checkout
                  ? formatPlanAmount(checkout.amountMinor)
                  : planPriceLabel(plan, periodicity)}
              </p>
            </div>
            <button type="button" aria-label="Cerrar" onClick={closeDialog}>
              ×
            </button>
          </header>

          {paymentBlocked && (
            <p className="plan-checkout-note" role="status">
              {BLOCKED_NOTE}
            </p>
          )}

          {reopen.isError && chargeOutcomeUncertain(reopen.error) && (
            <p className="plan-checkout-note" role="alert">
              No recibimos la respuesta del pago pendiente.{' '}
              {reopenUnlocked && !paymentBlocked
                ? 'Ya verificamos el estado. Puedes retomar el pago.'
                : 'Verifica el estado antes de volver a intentarlo.'}
            </p>
          )}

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
          ) : start.isSuccess && start.variables === 'transfer' ? (
            <p role="status">Período creado. Cierra esta ventana para reportar la transferencia.</p>
          ) : checkout ? (
            <>
              <p className="plan-checkout-note" role="status">
                DaviPay recibió la solicitud por{' '}
                <strong>{formatPlanAmount(checkout.amountMinor)}</strong>{' '}
                (referencia {checkout.reference}). El plan se aplica cuando el
                proveedor confirma el pago; el portal no declara un cobro por su
                cuenta.
              </p>

              {confirmation}

              <div className="plan-checkout-actions">
                {!paymentBlocked && !changedPayment && (
                  <button
                    type="button"
                    className="dash-lime"
                    disabled={busy || !reopenUnlocked}
                    onClick={retake}
                  >
                    {busy ? 'Abriendo pago…' : 'Volver a abrir el pago'}
                  </button>
                )}
                {(paymentBlocked || !reopenUnlocked) && onVerify && (
                  <button type="button" className="dash-lime" onClick={onVerify}>
                    Verificar estado
                  </button>
                )}
                <button
                  type="button"
                  className="dash-payment-secondary"
                  onClick={closeDialog}
                >
                  {paymentBlocked || !reopenUnlocked ? 'Cerrar' : 'Verificar estado'}
                </button>
              </div>

              {reopen.isError && !chargeOutcomeUncertain(reopen.error) && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(reopen.error)}{' '}
                  <button
                    type="button"
                    className="dash-payment-secondary"
                    disabled={busy || paymentBlocked || !reopenUnlocked}
                    onClick={retake}
                  >
                    Reintentar
                  </button>
                </p>
              )}
              {providerError && (
                <p className="dash-form-error" role="alert">
                  {providerError}{' '}
                  <button
                    type="button"
                    className="dash-payment-secondary"
                    disabled={busy || paymentBlocked}
                    onClick={() => void openSession(checkout)}
                  >
                    Reintentar
                  </button>
                </p>
              )}
            </>
          ) : changedPayment ? (
            // La API devolvió el pago pendiente (alta sin respuesta o reintento):
            // ni el formulario ni el alta se repiten; solo los datos reales de
            // la sesión y su confirmación explícita.
            confirmation
          ) : (
            <>
              <p className="plan-checkout-note">
                En el checkout seguro de DaviPay puedes elegir tarjeta o transferencia
                bancaria por PSE si está habilitada. El portal
                no recibe el número de la tarjeta y no aplica el plan hasta que
                el proveedor confirma el pago.
              </p>

              <p className="plan-checkout-card">Pago único por el período seleccionado. Débito automático desactivado.</p>
              <fieldset
                className="plan-consents"
                disabled={start.isPending || paymentBlocked}
              >
                <legend>Periodicidad del cobro</legend>
                {periodicities.map((option) => (
                  <label key={option} className="plan-consent">
                    {/*
                     * El nombre accesible explícito junta periodicidad y precio
                     * por opción (Sonar S6853); el texto visual de al lado no se
                     * duplica para lectores de pantalla.
                     */}
                    <input
                      type="radio"
                      name="plan-periodicity"
                      value={option}
                      aria-label={`${periodicityName(option)}: ${planPriceLabel(plan, option)}`}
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

              {start.isError && !reconciling && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(start.error)}
                </p>
              )}
              {reconciling && (
                <div className="plan-checkout-note" role="alert">
                  <p>
                    No recibimos la respuesta del alta: la API pudo registrarla,
                    así que no repetimos la contratación. Refrescamos el estado de
                    tu suscripción; si hay un período pendiente, retómalo para
                    pagarlo con su referencia e importe reales.
                  </p>
                </div>
              )}
              {providerError && (
                <p className="dash-form-error" role="alert">
                  {providerError}
                </p>
              )}

              <div className="plan-checkout-actions">
                {reconciling && !reopenUnlocked && onVerify && (
                  <button type="button" className="dash-payment-secondary" onClick={onVerify}>
                    Verificar estado
                  </button>
                )}
                {reconciling ? (
                  <button
                    type="button"
                    className="dash-lime"
                    disabled={busy || paymentBlocked || !reopenUnlocked}
                    onClick={retake}
                  >
                    {reopen.isPending ? 'Buscando el pago…' : 'Retomar pago pendiente'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="dash-lime"
                    disabled={start.isPending || opening || paymentBlocked}
                    onClick={() => start.mutate("gateway")}
                  >
                    {start.isPending || opening ? 'Preparando pago…' : 'Continuar al pago'}
                  </button>
                )}
                {onTransfer && !reconciling && (
                  <button type="button" className="dash-payment-secondary"
                    disabled={start.isPending || opening || paymentBlocked}
                    onClick={() => start.mutate('transfer')}>
                    Pagar por transferencia o llave
                  </button>
                )}
                <button
                  type="button"
                  className="dash-payment-secondary"
                  disabled={start.isPending || reopen.isPending}
                  onClick={closeDialog}
                >
                  {reconciling ? 'Verificar estado y cerrar' : 'Cancelar'}
                </button>
              </div>

              {reconciling && reopen.isError && !chargeOutcomeUncertain(reopen.error) && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(reopen.error)}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
