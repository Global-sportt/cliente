import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, currentSessionVersion, shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  confirmPlanUpgrade,
  fetchPlanCatalog,
  fetchVenueSubscription,
  quotePlanUpgrade,
  schedulePlanDowngrade,
  startPendingPayment,
  subscriptionKeys,
  type PlanOffer,
  type SubscriptionCheckout,
  type UpgradeQuote,
} from '../../api/subscriptions';
import { openDavipayCheckout } from '../../lib/davipayCheckout';
import { PlanComparison } from '../../components/plans/PlanComparison';
import { SubscriptionCheckoutDialog } from '../../components/plans/SubscriptionCheckoutDialog';
import { useOwnerPlan } from '../../dashboard/useOwnerPlan';
import {
  chargeOutcomeUncertain,
  periodKeyLabel,
  sessionPeriodKey,
} from '../../lib/subscriptionCheckout';
import {
  awaitingProviderConfirmation,
  checkoutAvailability,
  consentLabel,
  formatBillingDate,
  formatPlanAmount,
  periodLines,
  planEndpointFailure,
  planTransition,
  subscriptionAmountLabel,
  subscriptionCanPayPending,
  subscriptionStatusLabel,
  CHARGE_STATUS_LABEL,
} from '../../lib/plans';

const NO_CATALOG_MESSAGE =
  'La API todavía no publica el catálogo de planes. No mostramos precios inventados: vuelve a intentarlo cuando el endpoint esté disponible.';

const CATALOG_SERVER_ERROR =
  'La API respondió con un error al leer los planes. No mostramos precios inventados; inténtalo de nuevo en unos segundos.';

const SUBSCRIPTION_SERVER_ERROR =
  'No pudimos leer el detalle de la suscripción. Te mostramos solo el plan efectivo.';

/**
 * Estado y contratación del plan de la sede.
 *
 * El portal no calcula importes ni aplica planes: lee el catálogo comercial y
 * la suscripción de la API, abre el checkout del proveedor cuando corresponde y
 * vuelve a consultar el estado real después. Un ascenso se cotiza y se confirma
 * explícitamente; un descenso se programa para el fin del ciclo pagado.
 */
export function PlansPage() {
  const queryClient = useQueryClient();
  const ownerPlan = useOwnerPlan();
  const { establishmentId } = ownerPlan;
  const [checkoutPlan, setCheckoutPlan] = useState<PlanOffer | null>(null);
  const [quote, setQuote] = useState<UpgradeQuote | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [providerNote, setProviderNote] = useState<string | null>(null);
  /**
   * Pago pendiente que la API acaba de devolver. No se entrega al SDK hasta que
   * la persona vea su referencia, importe y período y lo confirme.
   */
  const [pendingSession, setPendingSession] = useState<SubscriptionCheckout | null>(null);
  /** Sin respuesta del POST de pago: la sesión pudo abrirse y no se repite a ciegas. */
  const [paymentUncertain, setPaymentUncertain] = useState(false);
  /**
   * Versión de sesión con la que la API devolvió el pago pendiente. Se compara
   * al abrirlo: un logout o un cambio de cuenta entre la respuesta y el clic no
   * puede cobrar ni dejar a la vista los datos de otra cuenta.
   */
  const pendingIdentity = useRef<number | null>(null);

  const catalog = useQuery({
    queryKey: subscriptionKeys.catalog(),
    queryFn: fetchPlanCatalog,
    retry: (failureCount, error) =>
      planEndpointFailure(error) ? false : shouldRetry(failureCount, error),
    staleTime: 5 * 60_000,
  });

  const subscription = useQuery({
    queryKey: subscriptionKeys.subscription(establishmentId ?? undefined),
    queryFn: () => fetchVenueSubscription(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: (failureCount, error) =>
      planEndpointFailure(error) || (error instanceof ApiError && error.status === 403)
        ? false
        : shouldRetry(failureCount, error),
  });

  const planById = useMemo(() => {
    const byId = new Map((catalog.data?.plans ?? []).map((plan) => [plan.id, plan]));
    return (planId: string | null | undefined) =>
      planId ? (byId.get(planId) ?? null) : null;
  }, [catalog.data]);

  const effectivePlanId =
    subscription.data?.effectivePlanId ?? ownerPlan.plan?.id ?? null;
  const currentTier = planById(effectivePlanId)?.tier ?? null;
  /**
   * Solo hay estado de suscripción cuando la API lo devolvió: mientras carga o
   * si falló, el estado es desconocido y no se ofrece ningún alta ni checkout
   * (un cobro a ciegas puede duplicar la suscripción de la sede).
   */
  const subscriptionKnown = Boolean(establishmentId) && subscription.isSuccess;

  const refreshSubscription = () => {
    void queryClient.invalidateQueries({
      queryKey: subscriptionKeys.subscription(establishmentId ?? undefined),
    });
    void ownerPlan.refetch();
  };

  const quoteUpgrade = useMutation({
    mutationFn: (plan: PlanOffer) => quotePlanUpgrade(establishmentId!, plan.id),
    onSuccess: (created, plan) => {
      setQuote(created);
      setActionMessage(
        `Cotización para ${plan.name}: ${formatPlanAmount(created.amountMinor)} por los ${created.remainingDays} días restantes del ciclo. Confírmala para activar el cobro.`,
      );
    },
    onError: () => setQuote(null),
  });

  const confirmUpgrade = useMutation({
    mutationFn: async (created: UpgradeQuote) => {
      // La identidad se captura al empezar: si la sesión cambia mientras la API
      // confirma la cotización o el SDK carga, no se abre un checkout a nombre
      // de nadie y no se anuncia un cierre que no ocurrió.
      const identity = currentSessionVersion();
      const session = await confirmPlanUpgrade(establishmentId!, created.id);
      if (currentSessionVersion() !== identity) return false;
      const opened = await openDavipayCheckout(session, 'onpage', {
        identity: () => currentSessionVersion() === identity,
      });
      return opened !== false;
    },
    onSuccess: (opened) => {
      if (!opened) {
        // La API registró el alta y el checkout no llegó a abrirse: se refresca
        // el estado para retomar el período pendiente sin repetir la
        // contratación, y sin anunciar ningún cobro.
        setProviderNote(
          'La API registró el alta, pero el checkout no llegó a abrirse. Refrescamos el estado: si queda un período pendiente, retómalo desde «Plan actual» sin repetir la contratación.',
        );
        refreshSubscription();
        return;
      }
      setQuote(null);
      // El checkout resuelve también cuando el usuario solo lo cierra: aquí no
      // se anuncia un cobro, se deja el ascenso en verificación y se consulta
      // el estado real de la suscripción.
      setProviderNote(
        'Cerraste el checkout de DaviPay. El ascenso queda en verificación: el plan nuevo se aplica cuando el proveedor confirma el pago. Verifica el estado en unos segundos.',
      );
      refreshSubscription();
    },
  });

  const downgrade = useMutation({
    mutationFn: (plan: PlanOffer) => schedulePlanDowngrade(establishmentId!, plan.id),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        subscriptionKeys.subscription(establishmentId ?? undefined),
        updated,
      );
      setActionMessage(
        updated.pendingChange
          ? `Descenso programado para el ${formatBillingDate(updated.pendingChange.effectiveAt)}.`
          : 'Descenso programado para el final del ciclo pagado.',
      );
    },
  });

  const pendingPayment = useMutation({
    mutationFn: async () => {
      const identity = currentSessionVersion();
      const session = await startPendingPayment(establishmentId!);
      // La sesión tampoco vale si la cuenta cambió: no se muestra ni se cobra.
      if (currentSessionVersion() !== identity) return null;
      pendingIdentity.current = identity;
      return session;
    },
    onSuccess: (session) => {
      if (!session) return;
      // Ni se abre ni se cobra aquí: primero se muestran los datos reales del
      // pago pendiente y se pide confirmación explícita.
      setPendingSession(session);
      setPaymentUncertain(false);
      setProviderNote(null);
    },
    onError: (error) => {
      // Un 4xx es la negativa legítima del contrato. Sin respuesta (red,
      // timeout, 5xx) la sesión pudo abrirse: se reconcilia el estado y no se
      // repite el POST a ciegas.
      if (!chargeOutcomeUncertain(error)) return;
      setPaymentUncertain(true);
      refreshSubscription();
    },
  });

  const openPendingPayment = useMutation({
    mutationFn: async (session: SubscriptionCheckout) => {
      // La identidad que vale es la de la respuesta de la API, no la del clic:
      // entre ambas puede haber un logout o un cambio de cuenta.
      const identity = pendingIdentity.current;
      if (identity === null || currentSessionVersion() !== identity) return false;
      const opened = await openDavipayCheckout(session, 'onpage', {
        identity: () => currentSessionVersion() === identity,
      });
      return opened !== false;
    },
    onSuccess: (opened) => {
      if (!opened) {
        // La sesión cambió con el SDK cargando o ya no vale: no se anuncia nada
        // y no se deja a la vista un pago de otra cuenta.
        setPendingSession(null);
        pendingIdentity.current = null;
        refreshSubscription();
        return;
      }
      // Misma regla: cerrar el checkout no confirma el pago del período.
      setPendingSession(null);
      pendingIdentity.current = null;
      setProviderNote(
        'Cerraste el checkout de DaviPay. El pago del período pendiente queda en verificación: el plan se aplica cuando el proveedor confirma el cobro. Verifica el estado en unos segundos.',
      );
      refreshSubscription();
    },
  });

  /**
   * Si el estado real deja de admitir un pago pendiente (el período se pagó o
   * la suscripción volvió a estar activa) la tarjeta del pago desaparece: no
   * queda una referencia vieja a un clic de distancia.
   */
  useEffect(() => {
    if (!pendingSession || !subscription.data) return;
    if (subscriptionCanPayPending(subscription.data)) return;
    setPendingSession(null);
    pendingIdentity.current = null;
  }, [pendingSession, subscription.data]);

  /**
   * Volver a consultar el estado no envía ninguna solicitud de pago y además
   * descarta la duda de un POST sin respuesta: con el estado verificado, la
   * persona puede retomar el pago a sabiendas.
   */
  const verifySubscription = () => {
    setPaymentUncertain(false);
    refreshSubscription();
  };

  const subscriptionError = subscription.error;
  const actionError =
    quoteUpgrade.error ??
    confirmUpgrade.error ??
    downgrade.error ??
    // Sin respuesta no se imprime el texto técnico del proveedor: el aviso de
    // la tarjeta explica que no sabemos si el pago llegó a abrirse.
    (paymentUncertain ? null : pendingPayment.error) ??
    openPendingPayment.error;

  return (
    <section className="dash-page plan-page">
      <header className="dash-page-head">
        <div>
          <h2>Mi plan</h2>
          <p>
            Compara precio y límites, revisa el estado de tu suscripción y
            contrata o cambia de plan.
          </p>
        </div>
      </header>

      {!establishmentId && (
        <p className="dash-empty">
          Necesitas una sede activa para ver el plan y la suscripción.
        </p>
      )}

      {establishmentId && (
        <section className="dash-card plan-summary" aria-labelledby="plan-summary-title">
          <h3 id="plan-summary-title">Plan actual</h3>

          {ownerPlan.isLoading && <p className="dash-empty">Cargando tu plan…</p>}

          {ownerPlan.error && (
            <div className="plan-inline-error">
              <p className="dash-form-error">{apiMessage(ownerPlan.error)}</p>
              <button
                type="button"
                className="dash-payment-secondary"
                onClick={() => void ownerPlan.refetch()}
              >
                Reintentar
              </button>
            </div>
          )}

          {(ownerPlan.plan || subscription.data) && (
            <p className="plan-summary-name">
              {subscription.data?.effectivePlanName ?? ownerPlan.plan?.name}
              {subscription.data && (
                <span className={`plan-status plan-status-${subscription.data.status}`}>
                  {subscriptionStatusLabel(subscription.data.status)}
                </span>
              )}
            </p>
          )}

          {subscription.isPending && !subscription.data && (
            <p className="dash-empty">Consultando la suscripción…</p>
          )}

          {subscriptionError && planEndpointFailure(subscriptionError) === 'missing' && (
            <p className="dash-empty">
              La API todavía no publica el detalle de la suscripción (importe,
              fechas y períodos). Te mostramos solo el plan efectivo.
            </p>
          )}

          {subscriptionError && planEndpointFailure(subscriptionError) === 'server' && (
            <p className="dash-empty">{SUBSCRIPTION_SERVER_ERROR}</p>
          )}

          {subscriptionError &&
            !planEndpointFailure(subscriptionError) &&
            !(subscriptionError instanceof ApiError && subscriptionError.status === 403) && (
              <p className="dash-form-error">{apiMessage(subscriptionError)}</p>
            )}

          {subscriptionError && (
            <div className="plan-inline-error">
              <p className="dash-empty">
                Sin el estado verificado no ofrecemos pagos: no sabemos si la sede
                ya tiene un cobro en curso. Vuelve a consultar el estado.
              </p>
              <button
                type="button"
                className="dash-payment-secondary"
                onClick={() => void subscription.refetch()}
              >
                Reintentar suscripción
              </button>
            </div>
          )}

          {subscription.data && (
            <>
              <dl className="plan-facts">
                <div>
                  <dt>Plan contratado</dt>
                  <dd>{subscription.data.planName}</dd>
                </div>
                <div>
                  <dt>Plan efectivo</dt>
                  <dd>{subscription.data.effectivePlanName}</dd>
                </div>
                <div>
                  <dt>Importe</dt>
                  <dd>{subscriptionAmountLabel(subscription.data)}</dd>
                </div>
                <div>
                  <dt>Período actual</dt>
                  <dd>
                    {formatBillingDate(subscription.data.currentPeriod?.startsAt ?? null)} –{' '}
                    {formatBillingDate(subscription.data.currentPeriod?.endsAt ?? null)}
                  </dd>
                </div>
                <div>
                  <dt>Próximo cobro</dt>
                  <dd>{formatBillingDate(subscription.data.nextChargeAt)}</dd>
                </div>
                <div>
                  <dt>Último cargo</dt>
                  <dd>
                    {subscription.data.latestCharge
                      ? `${formatPlanAmount(subscription.data.latestCharge.amountMinor)} · ${
                          CHARGE_STATUS_LABEL[subscription.data.latestCharge.status]
                        }`
                      : 'Sin cargos'}
                  </dd>
                </div>
              </dl>

              {awaitingProviderConfirmation(subscription.data) && (
                <p className="plan-checkout-note" role="status">
                  El pago está pendiente de confirmación del proveedor. Mientras
                  tanto la sede mantiene los límites de{' '}
                  {subscription.data.effectivePlanName}.
                </p>
              )}

              {subscription.data.pendingChange && (
                <p className="plan-consents-state">
                  Cambio programado a{' '}
                  <strong>
                    {planById(subscription.data.pendingChange.planId)?.name ??
                      subscription.data.pendingChange.planId}
                  </strong>{' '}
                  desde {formatBillingDate(subscription.data.pendingChange.effectiveAt)}.
                </p>
              )}

              <div className="plan-summary-actions">
                {subscriptionCanPayPending(subscription.data) &&
                  subscriptionKnown &&
                  !pendingSession && (
                    <button
                      type="button"
                      className="dash-lime"
                      disabled={pendingPayment.isPending || paymentUncertain}
                      onClick={() => pendingPayment.mutate()}
                    >
                      {pendingPayment.isPending
                        ? 'Consultando el pago…'
                        : 'Pagar período pendiente'}
                    </button>
                  )}
                <button
                  type="button"
                  className="dash-payment-secondary"
                  onClick={verifySubscription}
                >
                  Verificar estado
                </button>
              </div>

              {paymentUncertain && (
                <p className="plan-checkout-note" role="status">
                  No recibimos la respuesta del proveedor, así que no sabemos si el
                  pago pendiente se abrió. No repetimos la solicitud: verifica el
                  estado y retoma el pago si sigue pendiente.
                </p>
              )}

              {subscription.data.consents && (
                <p className="plan-consents-state">
                  Datos de tarjeta:{' '}
                  <strong>{consentLabel(subscription.data.consents.maskedCardData)}</strong>
                  {' · '}Referencia del proveedor:{' '}
                  <strong>{consentLabel(subscription.data.consents.storedReference)}</strong>
                  {' · '}Cobro automático:{' '}
                  <strong>{consentLabel(subscription.data.autoChargeConsent)}</strong>
                </p>
              )}

              <h4>Períodos</h4>
              {subscription.data.periods.length === 0 ? (
                <p className="dash-empty">Todavía no hay períodos facturados.</p>
              ) : (
                <ol className="plan-history">
                  {periodLines(subscription.data.periods).map((line) => (
                    <li key={line.id}>
                      <p className="plan-history-title">{line.title}</p>
                      <p>{line.detail}</p>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </section>
      )}

      {quote && (
        <section className="dash-card plan-quote" aria-labelledby="plan-quote-title">
          <h3 id="plan-quote-title">Confirmar ascenso</h3>
          <p>
            Importe prorrateado por el resto del ciclo:{' '}
            <strong>{formatPlanAmount(quote.amountMinor)}</strong> (vence{' '}
            {formatBillingDate(quote.expiresAt)}).
          </p>
          {subscriptionKnown && !subscriptionCanPayPending(subscription.data) ? (
            <div className="plan-summary-actions">
              <button
                type="button"
                className="dash-lime"
                disabled={confirmUpgrade.isPending}
                onClick={() => confirmUpgrade.mutate(quote)}
              >
                {confirmUpgrade.isPending ? 'Abriendo checkout…' : 'Confirmar y pagar'}
              </button>
              <button
                type="button"
                className="dash-payment-secondary"
                disabled={confirmUpgrade.isPending}
                onClick={() => setQuote(null)}
              >
                Descartar
              </button>
            </div>
          ) : subscriptionKnown ? (
            // La API ya registró el alta y hay un período pendiente: repetir la
            // contratación sobra; el pago se retoma desde «Plan actual».
            <p className="plan-checkout-note" role="status">
              El alta ya quedó registrada y hay un período pendiente. Retómalo en
              «Plan actual» para pagarlo con su referencia e importe, sin repetir
              la contratación.
            </p>
          ) : (
            // Sin el estado verificado no se envía la confirmación: la API ya
            // puede haber aplicado el cambio y el portal no lo sabe.
            <div className="plan-inline-error">
              <p className="dash-form-error">
                No pudimos verificar el estado de tu suscripción: no enviamos el
                cobro de esta cotización.
              </p>
              <button
                type="button"
                className="dash-payment-secondary"
                onClick={refreshSubscription}
              >
                Verificar estado
              </button>
            </div>
          )}
        </section>
      )}

      {pendingSession && (
        <section className="dash-card plan-quote" aria-labelledby="plan-pending-title">
          <h3 id="plan-pending-title">Pagar período pendiente</h3>
          <p>
            La API devolvió este pago pendiente: referencia{' '}
            <strong>{pendingSession.reference}</strong> por{' '}
            <strong>{formatPlanAmount(pendingSession.amountMinor)}</strong> (
            {periodKeyLabel(sessionPeriodKey(pendingSession))}). Abrimos el
            checkout de DaviPay al confirmar; el portal no declara el cobro.
          </p>
          <div className="plan-summary-actions">
            <button
              type="button"
              className="dash-lime"
              disabled={openPendingPayment.isPending}
              onClick={() => openPendingPayment.mutate(pendingSession)}
            >
              {openPendingPayment.isPending
                ? 'Abriendo pago…'
                : 'Abrir checkout del período pendiente'}
            </button>
            <button
              type="button"
              className="dash-payment-secondary"
              disabled={openPendingPayment.isPending}
              onClick={() => {
                // Descartar el pago no envía nada: solo se vuelve a consultar
                // el estado real de la suscripción.
                setPendingSession(null);
                pendingIdentity.current = null;
                refreshSubscription();
              }}
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

      <section className="dash-card plan-compare" aria-labelledby="plan-compare-title">
        <h3 id="plan-compare-title">Comparador de planes</h3>
        <p>Precio por periodicidad y límites tal como los publica la API.</p>

        {catalog.isPending && <p className="dash-empty">Cargando planes…</p>}

        {catalog.error && planEndpointFailure(catalog.error) && (
          <div className="plan-inline-error">
            <p className="dash-empty">
              {planEndpointFailure(catalog.error) === 'missing'
                ? NO_CATALOG_MESSAGE
                : CATALOG_SERVER_ERROR}
            </p>
            <button
              type="button"
              className="dash-payment-secondary"
              onClick={() => void catalog.refetch()}
            >
              Reintentar
            </button>
          </div>
        )}

        {catalog.error && !planEndpointFailure(catalog.error) && (
          <p className="dash-form-error">{apiMessage(catalog.error)}</p>
        )}

        {catalog.data && (
          <PlanComparison
            plans={catalog.data.plans}
            currentPlanId={effectivePlanId}
            renderAction={(plan) => {
              const availability = checkoutAvailability({
                plan,
                subscription: subscription.data,
                subscriptionKnown,
              });
              if (availability.reason === 'current') {
                return <p className="plan-action-note">Es tu plan actual.</p>;
              }

              // Sin estado de la suscripción no se cotiza ni se cobra: el
              // portal no sabe si la sede ya tiene un plan activo.
              if (availability.reason === 'unknown') {
                return (
                  <p className="plan-action-note">
                    Verificando tu suscripción… No ofrecemos un cobro hasta conocer tu estado actual.
                  </p>
                );
              }

              // Con una suscripción activa, un plan de otro nivel se cambia:
              // ascenso cotizado o descenso programado. El Free solo se ofrece
              // como descenso; sin suscripción activa, el Free no se contrata.
              const transition = planTransition(plan, subscription.data, currentTier);
              if (transition === 'upgrade') {
                return (
                  <button
                    type="button"
                    className="dash-lime"
                    disabled={quoteUpgrade.isPending}
                    onClick={() => quoteUpgrade.mutate(plan)}
                  >
                    {quoteUpgrade.isPending ? 'Cotizando…' : 'Ascender de plan'}
                  </button>
                );
              }
              if (transition === 'downgrade') {
                return (
                  <button
                    type="button"
                    className="dash-payment-secondary"
                    disabled={downgrade.isPending}
                    onClick={() => downgrade.mutate(plan)}
                  >
                    {downgrade.isPending ? 'Programando…' : 'Programar descenso'}
                  </button>
                );
              }
              if (availability.reason === 'free') {
                return <p className="plan-action-note">Plan sin costo.</p>;
              }
              return (
                <button
                  type="button"
                  className="dash-lime"
                  disabled={!availability.available}
                  onClick={() => setCheckoutPlan(plan)}
                >
                  {availability.available ? 'Contratar este plan' : 'Checkout no disponible'}
                </button>
              );
            }}
          />
        )}
      </section>

      {actionMessage && (
        <p className="dash-form-ok" role="status">
          {actionMessage}
        </p>
      )}
      {providerNote && (
        <p className="dash-form-ok" role="status">
          {providerNote}
        </p>
      )}
      {actionError && (
        <p className="dash-form-error" role="alert">
          {apiMessage(actionError)}
        </p>
      )}

      {checkoutPlan && establishmentId && (
        <SubscriptionCheckoutDialog
          establishmentId={establishmentId}
          plan={checkoutPlan}
          paymentBlocked={!subscriptionKnown}
          onClose={() => setCheckoutPlan(null)}
          onVerify={refreshSubscription}
          onVerifying={() => {
            setProviderNote(
              'El plan se aplica cuando el proveedor confirma el pago. Refresca el estado para verlo.',
            );
            refreshSubscription();
          }}
          openCheckout={(session, options) =>
            openDavipayCheckout(session, 'onpage', options)
          }
        />
      )}
    </section>
  );
}