import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { shouldRetry } from '../../api/client';
import {
  fetchVenueSubscription,
  subscriptionKeys,
} from '../../api/subscriptions';
import { usePermissions } from '../../auth/usePermissions';
import { formatBillingDate } from '../../lib/plans';

/**
 * Aviso de plan vencido o pausado para quien opera la sede.
 *
 * La compra sigue siendo del dueño (`establishment:update`). El administrador
 * ve el estado y la fecha, y que la renovación la hace el dueño.
 */
export function ExpiredPlanBanner({ establishmentId }: { establishmentId: string | null }) {
  const permissions = usePermissions(establishmentId ?? undefined);
  const canRead = permissions.requirePermission('establishment:read', { scope: 'tenant' });
  const canRenew = permissions.requirePermission('establishment:update', { scope: 'tenant' });
  const query = useQuery({
    queryKey: subscriptionKeys.subscription(establishmentId ?? undefined),
    queryFn: () => fetchVenueSubscription(establishmentId!),
    enabled: Boolean(establishmentId && canRead),
    retry: shouldRetry,
    staleTime: 60_000,
  });

  const status = query.data?.status;
  if (!establishmentId || (status !== 'expired' && status !== 'paused')) return null;

  const endsAt = query.data?.currentPeriod?.endsAt ?? query.data?.nextChargeAt ?? null;
  const when = endsAt ? formatBillingDate(endsAt) : null;
  const paused = status === 'paused';

  return (
    <section className="plan-banner" role="status" aria-labelledby="expired-plan-title">
      <div className="plan-banner-copy">
        <p className="plan-banner-kicker">{paused ? 'Plan pausado' : 'Plan vencido'}</p>
        <h2 id="expired-plan-title">
          {paused ? 'El plan de esta sede está pausado' : 'El plan de esta sede venció'}
          {when ? ` el ${when}` : ''}
        </h2>
        <p>
          {canRenew
            ? 'Renueva el plan para recuperar las funciones contratadas.'
            : 'El dueño puede renovar el plan. Esta cuenta no puede comprar ni renovar.'}
        </p>
      </div>
      {canRenew ? (
        <Link className="plan-banner-cta" to="/panel/planes">
          Renovar plan
        </Link>
      ) : null}
    </section>
  );
}
