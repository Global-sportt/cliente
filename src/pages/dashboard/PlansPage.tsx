import { useEffect, useMemo, useRef, useState } from 'react';
import { billingKeys } from './billingKeys';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, currentSessionVersion, shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  confirmPlanUpgrade,
  fetchPlanCatalog,
  fetchPlanDetail,
  fetchVenueSubscription,
  quotePlanUpgrade,
  schedulePlanDowngrade,
  setRenewalConsent,
  startPendingPayment,
  paymentOpeningChecks,
  subscriptionKeys,
  type PlanOffer,
  type SubscriptionCheckout,
  type UpgradeQuote,
  type VenueSubscription,
} from '../../api/subscriptions';
import { openDavipayCheckout } from '../../lib/davipayCheckout';
import { CalendarDays, CreditCard, Layers, ReceiptText } from 'lucide-react';
import './planPayments.css';
import { RenewalCoupon, RecoveryOffers } from './Campaigns';
import { ReportTransfer } from './Transfers';
import { useLocation } from 'react-router-dom';
import { PlanComparison } from '../../components/plans/PlanComparison';
import { SubscriptionCheckoutDialog } from '../../components/plans/SubscriptionCheckoutDialog';
import { usePermissions } from '../../auth/usePermissions';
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
  planLimitLines,
  planPeriodicities,
  planPriceLabel,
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
  const permissions = usePermissions(establishmentId ?? undefined);
  const canPurchase = permissions.requirePermission('establishment:update', {
    scope: 'tenant',
  });
  const [transferVenue, setTransferVenue] = useState<string | null>(null);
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
  /**
   * Sede con la que la API devolvió el pago pendiente. Se guarda junto con la
   * sesión: una respuesta de otro establecimiento no se pinta —ni siquiera un
   * instante— ni se entrega al SDK.
   */
  const [pendingVenueId, setPendingVenueId] = useState<string | null>(null);
  /** Sede visible ahora mismo, para juzgar respuestas que llegan tarde. */
  const currentVenue = useRef<string | null>(establishmentId ?? null);
  const venueVersion = useRef(0);
  useEffect(() => {
    currentVenue.current = establishmentId ?? null;
    venueVersion.current += 1;
    pendingIdentity.current = null;
    setPendingVenueId(null);
    setPendingSession(null);
    setTransferVenue(null);
    setCheckoutPlan(null);
    setQuote(null);
  }, [establishmentId]);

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

  const timeZone = useMemo(() => {
    const zone = subscription.data?.timezone || 'America/Bogota';
    try {
      return new Intl.DateTimeFormat('es-CO', {timeZone: zone}).resolvedOptions().timeZone;
    } catch {
      return 'America/Bogota';
    }
  }, [subscription.data?.timezone]);
  const billingDate = (date: string | null) => formatBillingDate(date, timeZone);

  const planById = useMemo(() => {
    const byId = new Map((catalog.data?.plans ?? []).map((plan) => [plan.id, plan]));
    return (planId: string | null | undefined) =>
      planId ? (byId.get(planId) ?? null) : null;
  }, [catalog.data]);

  const effectivePlanId =
    subscription.data?.effectivePlanId ?? ownerPlan.plan?.id ?? null;
  const currentTier = planById(effectivePlanId)?.tier ?? null;

  const planDetail = useQuery({
    queryKey: subscriptionKeys.detail(effectivePlanId),
    queryFn: () => fetchPlanDetail(effectivePlanId!),
    enabled: Boolean(effectivePlanId),
    retry: (failureCount, error) =>
      planEndpointFailure(error) ? false : shouldRetry(failureCount, error),
    staleTime: 5 * 60_000,
  });

  const currentPlanDetail = planDetail.data ?? planById(effectivePlanId);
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

  const requestedPeriod = new URLSearchParams(useLocation().search).get('periodId');
  const payablePeriod = subscription.data?.periods.find(period =>
    (period.status === 'pending' || period.status === 'failed') && !period.paidAt &&
    (subscription.data?.status !== 'active' || Date.parse(period.startsAt) === Date.parse(subscription.data.currentPeriod?.endsAt ?? '')));
  const staleLink = requestedPeriod !== null && requestedPeriod !== payablePeriod?.id;
  const reporting = useIsMutating({mutationKey:billingKeys.transferReport(payablePeriod?.id)}) > 0;
  /**
   * Hay un pago en curso cuya respuesta aún no confirma la API. Mientras tanto
   * no se ofrece ningún cobro nuevo —ni contratación, ni ascenso, ni descenso—
   * porque la API ya puede estar aplicándolo.
   */
  const verifying = Boolean(
    reporting || staleLink || payablePeriod?.transferStatus === 'pending' ||
    subscription.data?.latestCharge?.awaitingVerification,
  );

  const consent = useMutation({
    mutationFn: ({ venue, grant }: { venue: string; grant: boolean }) =>
      setRenewalConsent(venue, grant),
    onSettled: (_data, _error, { venue }) =>
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.subscription(venue) }),
  });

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
      // Con otro pago en verificación no se confirma nada: la API ya puede estar
      // aplicando un cobro y confirmar este ascenso duplicaría el cargo.
      if (verifying) return false;
      // La identidad se captura al empezar: si la sesión cambia mientras la API
      // confirma la cotización o el SDK carga, no se abre un checkout a nombre
      // de nadie y no se anuncia un cierre que no ocurrió.
      const identity = currentSessionVersion();
      const venue = establishmentId!;
      const session = await confirmPlanUpgrade(venue, created.id);
      if (currentSessionVersion() !== identity || currentVenue.current !== venue) {
        return false;
      }
      const opened = await openDavipayCheckout(session, 'onpage', {
        ...paymentOpeningChecks(venue,session),
        identity: () =>
          currentSessionVersion() === identity && currentVenue.current === venue,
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
    mutationFn: (planId: string) => schedulePlanDowngrade(establishmentId!, planId),
    onSuccess: (updated) => {
      const key = subscriptionKeys.subscription(establishmentId ?? undefined);
      const previousEffectivePlan = queryClient.getQueryData<VenueSubscription>(key)
        ?.effectivePlanId;
      queryClient.setQueryData(key, updated);
      // El descenso inmediato a Free cambia el plan efectivo: el menú se dibuja
      // con esas capacidades y no debe conservar las del plan anterior.
      if (updated.effectivePlanId !== previousEffectivePlan) {
        void queryClient.invalidateQueries({
          queryKey: subscriptionKeys.capabilities(updated.establishmentId),
        });
      }
      setActionMessage(
        updated.status==='expired'?'Renovación cancelada. La sede ya está en Free.':updated.pendingChange
          ? `Descenso programado para el ${billingDate(updated.pendingChange.effectiveAt)}.`
          : 'Descenso programado para el final del ciclo pagado.',
      );
    },
  });

  const pendingPayment = useMutation({
    mutationFn: async () => {
      const identity = currentSessionVersion();
      // La sede se captura al pedir la sesión: la respuesta vale para ella, no
      // para la que el dueño esté viendo cuando llegue.
      const venue = establishmentId!;
      const version = venueVersion.current;
      const session = requestedPeriod ? await startPendingPayment(venue,requestedPeriod) : await startPendingPayment(venue);
      // Otra cuenta u otra sede: la sesión no se muestra ni se cobra.
      if (
        currentSessionVersion() !== identity ||
        currentVenue.current !== venue ||
        venueVersion.current !== version
      ) {
        return null;
      }
      pendingIdentity.current = identity;
      setPendingVenueId(venue);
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
      // La reconciliación automática informa, pero no retira la duda: eso solo
      // lo hace una lectura pedida expresamente por la persona.
      refreshSubscription();
    },
  });

  /**
   * La tarjeta de pago solo existe para la sede con la que la API devolvió la
   * sesión. Al cambiar de sede deja de pintarse en el mismo render, sin mostrar
   * un instante la referencia de otro establecimiento.
   */
  const visiblePendingSession =
    pendingSession && pendingVenueId === establishmentId && !verifying ? pendingSession : null;

  /**
   * Abrir el pago pendiente exige el estado verificado **ahora**: una caché que
   * todavía dice «pago pendiente» no basta si la última lectura falló o sigue en
   * curso, porque no sabemos si el cobro ya se aplicó.
   */
  const showDue = subscriptionKnown && !staleLink && subscriptionCanPayPending(subscription.data);
  useEffect(() => {
    if (requestedPeriod && subscriptionKnown) {
      document.getElementById('pago-plan')?.scrollIntoView?.({ block: 'start' });
    }
  }, [requestedPeriod, subscriptionKnown, establishmentId]);
  useEffect(() => {
    if (visiblePendingSession) document.getElementById('plan-pending-title')?.focus();
  }, [visiblePendingSession]);

  const canOpenPending =
    Boolean(visiblePendingSession) &&
    subscriptionCanPayPending(subscription.data) &&
    subscriptionKnown &&
    !subscription.isFetching &&
    !paymentUncertain;

  const openPendingPayment = useMutation({
    mutationFn: async (session: SubscriptionCheckout) => {
      // La identidad y la sede que valen son las de la respuesta de la API, no
      // las del clic: entre ambas puede haber un logout, otra cuenta u otra sede.
      const identity = pendingIdentity.current;
      const venue = pendingVenueId;
      const version = venueVersion.current;
      if (identity === null || venue === null) return false;
      if (!canOpenPending) return false;
      if (currentSessionVersion() !== identity || currentVenue.current !== venue) {
        return false;
      }
      const opened = await openDavipayCheckout(session, 'onpage', {
        ...paymentOpeningChecks(venue,session),
        identity: () =>
          venueVersion.current === version &&
          currentSessionVersion() === identity &&
          currentVenue.current === venue,
      });
      return opened !== false;
    },
    onSuccess: (opened) => {
      setPendingVenueId(null);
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
    setPendingVenueId(null);
  }, [pendingSession, subscription.data]);

  /**
   * Lectura explícita del estado que decide la duda de un POST sin respuesta.
   *
   * Se espera la respuesta: la duda se retira **solo** si esa lectura llega
   * bien. Mientras está en vuelo —y si falla— el pago sigue bloqueado, porque
   * repetirlo a ciegas podría duplicar el cobro.
   */
  const verifyPaymentState = async () => {
    try {
      await queryClient.fetchQuery({
        queryKey: subscriptionKeys.subscription(establishmentId ?? undefined),
        queryFn: () => fetchVenueSubscription(establishmentId!),
        staleTime: 0,
        retry: false,
      });
      setPaymentUncertain(false);
    } catch {
      // Sin lectura nueva y exitosa la duda sigue y el cobro queda bloqueado.
    }
    void ownerPlan.refetch();
  };

  /**
   * Volver a consultar el estado no envía ninguna solicitud de pago. Con un
   * pago en duda, la verificación espera la lectura antes de desbloquear.
   */
  const verifySubscription = () => {
    if (paymentUncertain) {
      void verifyPaymentState();
      return;
    }
    refreshSubscription();
  };

  /**
   * Contador de lecturas exitosas de la suscripción. La tarjeta de pago lo usa
   * para exigir una lectura **posterior** a la que falló: la marca de tiempo no
   * distingue dos lecturas del mismo milisegundo.
   */
  const subscriptionReads =
    queryClient.getQueryState(
      subscriptionKeys.subscription(establishmentId ?? undefined),
    )?.dataUpdateCount ?? 0;

  const subscriptionError = subscription.error;
  /**
   * Un POST sin respuesta no imprime su texto técnico ni cuando la lectura ya
   * confirmó el estado: sigue sin saberse si el proveedor llegó a abrir el pago.
   */
  const pendingPaymentError =
    pendingPayment.error && chargeOutcomeUncertain(pendingPayment.error)
      ? null
      : pendingPayment.error;
  const actionError =
    (consent.variables?.venue === establishmentId ? consent.error : null) ??
    quoteUpgrade.error ??
    confirmUpgrade.error ??
    downgrade.error ??
    pendingPaymentError ??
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

      {establishmentId && subscription.data && (
        <nav className="plan-links" aria-label="Secciones de mi plan">
          <a href="#plan-summary-title"><Layers/>Mi plan</a>
          <a href="#pago-plan"><CreditCard/>Pago de planes</a>
          <a href="#historial-plan"><ReceiptText/>Historial</a>
          <a href="#plan-compare-title"><CalendarDays/>Comparar planes</a>
        </nav>
      )}

      {!establishmentId && (
        <p className="dash-empty">
          Necesitas una sede activa para ver el plan y la suscripción.
        </p>
      )}

      {establishmentId && !canPurchase && (
        <p className="dash-empty" role="status">
          Puedes consultar el plan de la sede. Contratar, ascender o pagar es del dueño.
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

          {planDetail.isPending && effectivePlanId && !currentPlanDetail && (
            <p className="dash-empty">Cargando el detalle del plan…</p>
          )}

          {currentPlanDetail && (
            <div className="plan-current-detail">
              <dl className="plan-facts">
                <div>
                  <dt>Precio</dt>
                  <dd>
                    {planPeriodicities(currentPlanDetail).length === 0
                      ? 'Gratis'
                      : planPeriodicities(currentPlanDetail)
                          .map((periodicity) => planPriceLabel(currentPlanDetail, periodicity))
                          .join(' · ')}
                  </dd>
                </div>
                <div>
                  <dt>Límites</dt>
                  <dd>{planLimitLines(currentPlanDetail).join(' · ')}</dd>
                </div>
              </dl>
              <h4>Prestaciones</h4>
              {(currentPlanDetail.benefits ?? []).length === 0 ? (
                <p className="plan-benefits-empty">Sin prestaciones adicionales.</p>
              ) : (
                <ul className="plan-benefits">
                  {(currentPlanDetail.benefits ?? []).map((benefit) => (
                    <li key={benefit.capability}>
                      <span className="plan-benefit-mark" aria-hidden="true">
                        ✓
                      </span>
                      {benefit.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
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
                    {billingDate(subscription.data.currentPeriod?.startsAt ?? null)} –{' '}
                    {billingDate(subscription.data.currentPeriod?.endsAt ?? null)}
                  </dd>
                </div>
                <div>
                  <dt>Próximo vencimiento</dt>
                  <dd>{billingDate(subscription.data.nextChargeAt)}</dd>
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

              <section className="plan-payments billing-tools" id="pago-plan" aria-labelledby="pago-title">
                <div className="plan-payment-head">
                  <div>
                    <h3 id="pago-title">Pago de planes</h3>
                    <p>{!subscriptionKnown ? 'Estado sin verificar' : staleLink ? 'Revisa el enlace de pago' :
                      verifying ? 'Pago en verificación' : showDue ? 'Pago pendiente' :
                      subscription.data.cancelAtPeriodEnd ? 'Renovación cancelada' :
                      subscription.data.status === 'expired' ? 'Suscripción finalizada' : 'Sin pagos pendientes'}</p>
                    {showDue && payablePeriod && (
                      <span>{billingDate(payablePeriod.startsAt)} – {billingDate(payablePeriod.endsAt)}</span>
                    )}
                  </div>
                  {showDue && payablePeriod && <div>
                    <span>{verifying ? 'Importe en revisión' : 'Total del período'}</span>
                    <strong>{formatPlanAmount(payablePeriod.amountMinor)} COP</strong>
                  </div>}
                </div>
                {canPurchase && showDue && !verifying && !paymentUncertain && !visiblePendingSession &&
                  <p>Elige tarjeta o PSE en DaviPay según disponibilidad. Si ya transferiste el dinero, reporta el pago por llave o transferencia para su verificación.</p>}
              {awaitingProviderConfirmation(subscription.data) && !verifying && (
                <p className="plan-checkout-note" role="status">
                  El pago está pendiente de confirmación del proveedor. Mientras
                  tanto la sede mantiene los límites de{' '}
                  {subscription.data.effectivePlanName}.
                </p>
              )}

              {subscriptionKnown && subscription.data.status === 'active' &&
                subscriptionCanPayPending(subscription.data) && (
                  <p className="plan-consents-state" role="status">
                    La renovación está pendiente. El plan se renovará cuando se confirme el pago.
                    {subscription.data.graceEndsAt && Number.isFinite(Date.parse(subscription.data.graceEndsAt)) && (
                      <> Si el pago sigue pendiente, la sede pasará al plan gratuito al terminar el período de gracia
                        el{' '}
                        <time dateTime={subscription.data.graceEndsAt}>
                          {new Date(subscription.data.graceEndsAt).toLocaleString('es-CO', {
                            timeZone, dateStyle: 'long', timeStyle: 'short',
                          })}
                        </time> ({timeZone === 'America/Bogota' ? 'hora de Colombia' : timeZone}).
                      </>
                    )}
                  </p>
                )}
              {subscription.data.pendingChange && (
                <p className="plan-consents-state">
                  Cambio programado a{' '}
                  <strong>
                    {planById(subscription.data.pendingChange.planId)?.name ??
                      subscription.data.pendingChange.planId}
                  </strong>{' '}
                  desde {billingDate(subscription.data.pendingChange.effectiveAt)}.
                </p>
              )}

              {staleLink && subscriptionKnown && <p role="alert">Este enlace no corresponde a la deuda actual. Comprueba la sede seleccionada o <a href="/panel/planes">consulta tus planes</a>.</p>}
              {subscription.data?.latestCharge?.awaitingVerification && (
                <p role="status">Estamos verificando tu pago. Evita pagar de nuevo hasta confirmar el resultado.</p>
              )}
              <div className="plan-summary-actions">
                {canPurchase && !verifying &&
                  subscriptionCanPayPending(subscription.data) &&
                  subscriptionKnown &&
                  !visiblePendingSession && (
                    <button
                      type="button"
                      className="dash-lime"
                      disabled={
                        pendingPayment.isPending ||
                        paymentUncertain ||
                        subscription.isFetching
                      }
                      onClick={() => {
                        // Con el estado sin verificar —o con una lectura en
                        // vuelo— no se pide otra sesión de pago.
                        if (
                          !subscriptionKnown ||
                          paymentUncertain ||
                          subscription.isFetching
                        ) {
                          return;
                        }
                        pendingPayment.mutate();
                      }}
                    >
                      {pendingPayment.isPending
                        ? 'Consultando el pago…'
                        : 'Pagar período pendiente'}
                    </button>
                  )}
                <button
                  type="button"
                  className="dash-payment-secondary"
                  disabled={subscription.isFetching}
                  onClick={verifySubscription}
                >
                  Verificar estado
                </button>
              </div>

              {paymentUncertain && (
                <p className="plan-checkout-note" role="status">
                  No recibimos la respuesta del proveedor, así que no sabemos si el
                  pago pendiente se abrió. No repetimos la solicitud: verifica el
                  estado y retoma el pago si sigue pendiente. Mientras la consulta
                  esté en curso —o si falla— el pago queda bloqueado.
                </p>
              )}


              {canPurchase && !staleLink && subscriptionKnown && establishmentId && payablePeriod &&
                !visiblePendingSession && !paymentUncertain && !pendingPayment.isPending && !openPendingPayment.isPending &&
                subscriptionCanPayPending(subscription.data) && !subscription.data.latestCharge?.awaitingVerification && (
                  <ReportTransfer expanded={transferVenue===establishmentId} destination={subscription.data.transferDestination} key={payablePeriod.id+'-'+payablePeriod.transferStatus} venue={establishmentId} period={payablePeriod}
                    refresh={()=>subscription.refetch()}/>
                )}
              {canPurchase && subscriptionKnown && establishmentId && subscription.data.status==='active' &&
                !subscription.data.cancelAtPeriodEnd && !payablePeriod && (
                  <RenewalCoupon key={establishmentId} venue={establishmentId} amount={subscription.data.couponAmountMinor}
                    refresh={()=>subscription.refetch()}/>
                )}
              {canPurchase && subscriptionKnown && establishmentId && !subscription.data.couponAmountMinor &&
                subscription.data.hasSuspensionHistory && (subscription.data.status==='paused'||subscription.data.status==='active') &&
                <RecoveryOffers venue={establishmentId} paused={subscription.data.status==='paused'}/>}
              <details className="renewal-settings">
                <summary>Renovación y permisos</summary>
                <p>Débito automático desactivado. Cada pago requiere tu confirmación.</p>
              {subscription.data.consents && (
                <p className="plan-consents-state">
                  Datos de tarjeta:{' '}
                  <strong>{consentLabel(subscription.data.consents.maskedCardData)}</strong>
                  {' · '}Referencia del proveedor:{' '}
                  <strong>{consentLabel(subscription.data.consents.storedReference)}</strong>
                  {' · '}Preparación de la renovación:{' '}
                  <strong>{consentLabel(subscription.data.autoChargeConsent)}</strong>
                </p>
              )}

              {canPurchase && subscriptionKnown && subscription.data.status === 'active' && (
                <div className="plan-checkout-note">
                  <p>
                    Si autorizas la renovación, se prepara
                    una sesión al vencer el plan y se puede reintentar tras un rechazo, como
                    máximo seis veces con al menos 24 horas entre intentos durante los siete días de gracia. Debes confirmar
                    el pago en DaviPay. Esta autorización no guarda tu tarjeta.
                  </p>
                  <button type="button" className="dash-payment-secondary"
                    disabled={consent.isPending || subscription.isFetching}
                    onClick={() => consent.mutate({
                      venue: establishmentId!,
                      grant: !subscription.data!.autoChargeConsent.granted,
                    })}>
                    {subscription.data.autoChargeConsent.granted
                      ? 'Dejar de preparar pagos de renovación'
                      : 'Preparar pagos de renovación'}
                  </button>
                </div>
              )}
              {canPurchase && subscriptionKnown && subscription.data.status==='active' && payablePeriod && (
                <button type="button" className="dash-payment-secondary" disabled={downgrade.isPending || verifying}
                  onClick={()=>{
                    // Con un pago en verificación no se programa nada: el cobro
                    // en curso puede estar aplicándose.
                    if (verifying) return;
                    if(window.confirm('¿Cancelar la renovación pendiente y pasar a Free ahora? Si ya enviaste un pago, deberá revisarse.'))
                      downgrade.mutate('free');
                  }}>Cancelar renovación y pasar a Free</button>
              )}
              </details>
              </section>
              <h4 id="historial-plan">Historial de pagos y períodos</h4>
              {subscription.data.periods.length === 0 ? (
                <p className="dash-empty">Todavía no hay períodos facturados.</p>
              ) : (
                <ol className="plan-history">
                  {periodLines(subscription.data.periods, timeZone).map((line) => (
                    <li key={line.id} className="period-entry">
                      <p className="plan-history-title">{line.title}</p>
                      <p>{line.detail}</p>
                      {line.paymentDate && <small>Fecha del pago · {billingDate(line.paymentDate)}</small>}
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
            {billingDate(quote.expiresAt)}).
          </p>
          {canPurchase && verifying ? (
            <p className="plan-checkout-note" role="status">
              Hay un pago en verificación: no enviamos el cobro de esta cotización
              hasta confirmar su resultado.
            </p>
          ) : canPurchase && subscriptionKnown && !subscriptionCanPayPending(subscription.data) ? (
            <div className="plan-summary-actions">
              <button
                type="button"
                className="dash-lime"
                disabled={confirmUpgrade.isPending || verifying}
                onClick={() => {
                  if (verifying) return;
                  confirmUpgrade.mutate(quote);
                }}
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

      {canPurchase && visiblePendingSession && (
        <section className="dash-card plan-quote" aria-labelledby="plan-pending-title">
          <h3 id="plan-pending-title" tabIndex={-1}>Pagar período pendiente</h3>
          <p>
            Referencia de pago{' '}
            <strong>{visiblePendingSession.reference}</strong> por{' '}
            <strong>{formatPlanAmount(visiblePendingSession.amountMinor)}</strong> (
            {periodKeyLabel(sessionPeriodKey(visiblePendingSession))}).
          </p>
          <p>
            En DaviPay elige tarjeta o transferencia bancaria por PSE si está habilitada.
            Si ya pagaste, verifica el estado antes de intentar de nuevo. Al confirmarse
            el pago se detienen los reintentos de este período.
          </p>
          <div className="plan-summary-actions">
            <button
              type="button"
              className="dash-lime"
              disabled={openPendingPayment.isPending || !canOpenPending}
              onClick={() => {
                // Ni con el estado sin verificar ni con una lectura en vuelo se
                // entrega la sesión al SDK, aunque la caché aún diga «pendiente».
                if (!canOpenPending || !visiblePendingSession) return;
                openPendingPayment.mutate(visiblePendingSession);
              }}
            >
              {openPendingPayment.isPending
                ? 'Abriendo pago…'
                : 'Abrir checkout del período pendiente'}
            </button>
            <button
              type="button"
              className="dash-payment-secondary"
              disabled={openPendingPayment.isPending || !canOpenPending}
              onClick={() => {
                // Descartar el pago no envía nada: solo se vuelve a consultar
                // el estado real de la suscripción.
                setPendingSession(null);
                pendingIdentity.current = null;
                setPendingVenueId(null);
                refreshSubscription();
              }}
            >
              Cancelar
            </button>
          </div>
          {!canOpenPending && (
            <p className="plan-checkout-note" role="status">
              El estado de la suscripción no está verificado: no abrimos este pago
              hasta confirmarlo. Verifica el estado y vuelve a intentarlo.
            </p>
          )}
        </section>
      )}

      <section className="dash-card plan-compare" aria-labelledby="plan-compare-title">
        <h3 id="plan-compare-title">Comparador de planes</h3>
        <p>Compara los precios, los límites y las prestaciones de cada plan.</p>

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

        {catalog.data && verifying && canPurchase && (
          <p className="plan-action-note" role="status">
            Hay un pago en verificación: no contratamos ni cambiamos tu plan hasta
            confirmar su resultado.
          </p>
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

              if (!canPurchase) {
                return (
                  <p className="plan-action-note">
                    Contratar o cambiar el plan es del dueño de la sede.
                  </p>
                );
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
                    disabled={quoteUpgrade.isPending || verifying}
                    onClick={() => {
                      // Con otro pago en verificación no se cotiza ni se cobra.
                      if (verifying) return;
                      quoteUpgrade.mutate(plan);
                    }}
                  >
                    {quoteUpgrade.isPending ? 'Cotizando…' : 'Ascender de plan'}
                  </button>
                );
              }
              if (transition === 'downgrade') {
                const usage=subscription.data?.usage;
                const excess=usage && (usage.spaces>plan.limits.spaces || usage.monthlyBookings>plan.limits.monthlyBookings);
                return (<>
                  {excess && <p role="status">El uso actual de la sede supera los límites de este plan.
                    Tienes {usage.spaces} espacios activos y {usage.monthlyBookings} reservas este mes.
                    El nuevo plan incluye {plan.limits.spaces} espacios y {plan.limits.monthlyBookings} reservas al mes.
                    Los datos existentes se conservan.</p>}
                  <button
                    type="button"
                    className="dash-payment-secondary"
                    disabled={downgrade.isPending || verifying || (plan.id!=='free' && excess)}
                    onClick={() => {
                      if (verifying) return;
                      downgrade.mutate(plan.id);
                    }}
                  >
                    {downgrade.isPending ? 'Programando…' : 'Programar descenso'}
                  </button></>
                );
              }
              if (availability.reason === 'free') {
                return <p className="plan-action-note">Plan sin costo.</p>;
              }
              return (
                <button
                  type="button"
                  className="dash-lime"
                  disabled={!availability.available || verifying}
                  onClick={() => {
                    if (verifying) return;
                    setCheckoutPlan(plan);
                  }}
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

      {canPurchase && checkoutPlan && establishmentId && (
        <SubscriptionCheckoutDialog
          establishmentId={establishmentId}
          plan={checkoutPlan}
          onTransfer={subscription.data?.transferDestination ? () => {
            setCheckoutPlan(null);
            setTransferVenue(establishmentId);
            document.getElementById('pago-plan')?.scrollIntoView?.({block:'start'});
          } : undefined}
          paymentBlocked={!subscriptionKnown || verifying}
          lastReadCount={subscriptionReads}
          onClose={() => setCheckoutPlan(null)}
          onVerify={refreshSubscription}
          onVerifying={() => {
            setProviderNote(
              'El plan se aplica cuando el proveedor confirma el pago. Refresca el estado para verlo.',
            );
            refreshSubscription();
          }}
          openCheckout={(session, options) =>
            openDavipayCheckout(session, 'onpage', {...options,...paymentOpeningChecks(establishmentId!,session)})
          }
        />
      )}
    </section>
  );
}
