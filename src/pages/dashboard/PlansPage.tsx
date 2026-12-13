import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  fetchPlanCatalog,
  fetchVenueSubscription,
  pauseVenueSubscription,
  resumeVenueSubscription,
  subscriptionKeys,
  type PlanOffer,
} from '../../api/subscriptions';
import { PlanComparison } from '../../components/plans/PlanComparison';
import { SubscriptionCheckoutDialog } from '../../components/plans/SubscriptionCheckoutDialog';
import { useOwnerPlan } from '../../dashboard/useOwnerPlan';
import {
  checkoutAvailability,
  formatBillingDate,
  historyLines,
  maskedPaymentMethodLabel,
  planEndpointFailure,
  subscriptionAmountLabel,
  subscriptionCanPause,
  subscriptionCanResume,
  subscriptionStatusLabel,
} from '../../lib/plans';

const NO_CATALOG_MESSAGE =
  'La API todavía no publica el catálogo de planes. No mostramos precios inventados: vuelve a intentarlo cuando el endpoint esté disponible.';

const CATALOG_SERVER_ERROR =
  'La API respondió con un error al leer los planes. No mostramos precios inventados; inténtalo de nuevo en unos segundos.';

const SUBSCRIPTION_SERVER_ERROR =
  'No pudimos leer el detalle de la suscripción. Te mostramos solo el plan activo.';

function planNameResolver(plans: readonly PlanOffer[]) {
  const byId = new Map(plans.map((plan) => [plan.id, plan.name]));
  return (planId: string) => byId.get(planId) ?? planId;
}

export function PlansPage() {
  const queryClient = useQueryClient();
  const ownerPlan = useOwnerPlan();
  const { establishmentId } = ownerPlan;
  const [checkoutPlan, setCheckoutPlan] = useState<PlanOffer | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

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

  const currentPlanId =
    ownerPlan.plan?.id ?? subscription.data?.planId ?? null;
  const planNames = useMemo(
    () => planNameResolver(catalog.data?.plans ?? []),
    [catalog.data],
  );

  const paused = useMutation({
    mutationFn: () => pauseVenueSubscription(establishmentId!),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        subscriptionKeys.subscription(establishmentId ?? undefined),
        updated,
      );
      setActionMessage('La suscripción quedó en pausa. Puedes reactivarla cuando quieras.');
    },
  });

  const resumed = useMutation({
    mutationFn: () => resumeVenueSubscription(establishmentId!),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        subscriptionKeys.subscription(establishmentId ?? undefined),
        updated,
      );
      setActionMessage('La suscripción volvió a estar activa.');
    },
  });

  const subscriptionError = subscription.error;
  const actionError = paused.error ?? resumed.error;

  return (
    <section className="dash-page plan-page">
      <header className="dash-page-head">
        <div>
          <h2>Mi plan</h2>
          <p>
            Compara las prestaciones, revisa el importe y las fechas de tu
            suscripción antes de cambiarla.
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

          {ownerPlan.plan && (
            <p className="plan-summary-name">
              {ownerPlan.plan.name}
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
              fechas e historial). Te mostramos solo el plan activo.
            </p>
          )}

          {subscriptionError && planEndpointFailure(subscriptionError) === 'server' && (
            <p className="dash-empty">{SUBSCRIPTION_SERVER_ERROR}</p>
          )}

          {subscriptionError && !planEndpointFailure(subscriptionError) && (
            <p className="dash-form-error">{apiMessage(subscriptionError)}</p>
          )}

          {subscription.data && (
            <>
              <dl className="plan-facts">
                <div>
                  <dt>Importe</dt>
                  <dd>{subscriptionAmountLabel(subscription.data)}</dd>
                </div>
                <div>
                  <dt>Periodo actual</dt>
                  <dd>
                    {formatBillingDate(subscription.data.currentPeriodStart)} –{' '}
                    {formatBillingDate(subscription.data.currentPeriodEnd)}
                  </dd>
                </div>
                <div>
                  <dt>Próximo cobro</dt>
                  <dd>{formatBillingDate(subscription.data.nextChargeAt)}</dd>
                </div>
                <div>
                  <dt>Método de pago</dt>
                  <dd>
                    {maskedPaymentMethodLabel(subscription.data.paymentMethod) ??
                      'Sin tarjeta guardada'}
                  </dd>
                </div>
              </dl>

              <div className="plan-summary-actions">
                {subscriptionCanPause(subscription.data) && (
                  <button
                    type="button"
                    className="dash-payment-secondary"
                    disabled={paused.isPending}
                    onClick={() => paused.mutate()}
                  >
                    {paused.isPending ? 'Pausando…' : 'Pausar suscripción'}
                  </button>
                )}
                {subscriptionCanResume(subscription.data) && (
                  <button
                    type="button"
                    className="dash-lime"
                    disabled={resumed.isPending}
                    onClick={() => resumed.mutate()}
                  >
                    {resumed.isPending ? 'Reactivando…' : 'Reactivar suscripción'}
                  </button>
                )}
              </div>

              <h4>Cambios de plan</h4>
              {subscription.data.history.length === 0 ? (
                <p className="dash-empty">Todavía no hay cambios registrados.</p>
              ) : (
                <ol className="plan-history">
                  {historyLines(subscription.data.history, planNames).map((line) => (
                    <li key={line.id}>
                      <p className="plan-history-title">{line.title}</p>
                      <p>{line.detail}</p>
                      <p className="plan-history-date">{formatBillingDate(line.at)}</p>
                    </li>
                  ))}
                </ol>
              )}

              {subscription.data.consents && (
                <p className="plan-consents-state">
                  Guardar tarjeta:{' '}
                  <strong>{subscription.data.consents.savedCard ? 'autorizado' : 'no autorizado'}</strong>
                  {' · '}Cobro automático:{' '}
                  <strong>{subscription.data.consents.autoCharge ? 'autorizado y revocable' : 'no autorizado'}</strong>
                </p>
              )}
            </>
          )}
        </section>
      )}

      <section className="dash-card plan-compare" aria-labelledby="plan-compare-title">
        <h3 id="plan-compare-title">Comparador de planes</h3>
        <p>Precio, periodicidad y prestaciones tal como los publica la API.</p>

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
            currentPlanId={currentPlanId}
            renderAction={(plan) => {
              const availability = checkoutAvailability({
                catalog: catalog.data,
                plan,
                subscription: subscription.data,
              });
              if (availability.reason === 'current') {
                return <p className="plan-action-note">Es tu plan actual.</p>;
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
                  {availability.available ? 'Elegir este plan' : 'Checkout no disponible'}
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
      {actionError && (
        <p className="dash-form-error" role="alert">
          {apiMessage(actionError)}
        </p>
      )}

      {checkoutPlan && catalog.data && establishmentId && (
        <SubscriptionCheckoutDialog
          establishmentId={establishmentId}
          plan={checkoutPlan}
          catalog={catalog.data}
          subscription={subscription.data ?? null}
          onClose={() => setCheckoutPlan(null)}
        />
      )}
    </section>
  );
}
