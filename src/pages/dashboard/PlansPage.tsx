import { useMemo, useState } from 'react';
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
  type UpgradeQuote,
} from '../../api/subscriptions';
import { openDavipayCheckout } from '../../lib/davipayCheckout';
import { PlanComparison } from '../../components/plans/PlanComparison';
import { SubscriptionCheckoutDialog } from '../../components/plans/SubscriptionCheckoutDialog';
import { useOwnerPlan } from '../../dashboard/useOwnerPlan';
import { pendingPeriodKey } from '../../lib/subscriptionCheckout';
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
      if (!opened) return;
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
      if (currentSessionVersion() !== identity) return false;
      const opened = await openDavipayCheckout(session, 'onpage', {
        identity: () => currentSessionVersion() === identity,
      });
      return opened !== false;
    },
    onSuccess: (opened) => {
      if (!opened) return;
      // Misma regla: cerrar el checkout no confirma el pago del período.
      setProviderNote(
        'Cerraste el checkout de DaviPay. El pago del período pendiente queda en verificación: el plan se aplica cuando el proveedor confirma el cobro. Verifica el estado en unos segundos.',
      );
      refreshSubscription();
    },
  });

  const subscriptionError = subscription.error;
  const actionError =
    quoteUpgrade.error ??
    confirmUpgrade.error ??
    downgrade.error ??
    pendingPayment.error;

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
                {subscriptionCanPayPending(subscription.data) && subscriptionKnown && (
                  <button
                    type="button"
                    className="dash-lime"
                    disabled={pendingPayment.isPending}
                    onClick={() => pendingPayment.mutate()}
                  >
                    {pendingPayment.isPending
                      ? 'Abriendo pago…'
                      : 'Pagar período pendiente'}
                  </button>
                )}
                <button
                  type="button"
                  className="dash-payment-secondary"
                  onClick={refreshSubscription}
                >
                  Verificar estado
                </button>
              </div>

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
          {subscriptionKnown ? (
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
          paymentPeriod={pendingPeriodKey(subscription.data)}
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