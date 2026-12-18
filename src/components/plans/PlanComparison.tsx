import type { ReactNode } from 'react';
import type { PlanOffer } from '../../api/subscriptions';
import {
  periodicityName,
  planLimitLines,
  planPeriodicities,
  planPriceLabel,
  sortPlans,
} from '../../lib/plans';

/**
 * Comparador de planes compartido por la vista pública y la del dueño.
 *
 * Precios por periodicidad, límites comerciales y prestaciones salen del
 * catálogo de la API, sin cálculos del cliente: el portal nunca inventa un
 * importe. El plan efectivo se marca con `aria-current` y un texto visible.
 */
export function PlanComparison({
  plans,
  currentPlanId,
  renderAction,
  label = 'Comparación de planes',
}: {
  plans: readonly PlanOffer[];
  currentPlanId?: string | null;
  renderAction?: (plan: PlanOffer) => ReactNode;
  label?: string;
}) {
  if (plans.length === 0) {
    return (
      <p className="dash-empty">
        La API todavía no publica el catálogo de planes. Vuelve a intentarlo más tarde.
      </p>
    );
  }

  return (
    <ul className="plan-grid" aria-label={label}>
      {sortPlans(plans).map((plan) => {
        const current = plan.id === currentPlanId;
        const periodicities = planPeriodicities(plan);
        return (
          <li key={plan.id}>
            <article
              className={current ? 'plan-card is-current' : 'plan-card'}
              aria-current={current ? 'true' : undefined}
              aria-labelledby={`plan-${plan.id}-name`}
            >
              <header className="plan-card-head">
                <h3 id={`plan-${plan.id}-name`}>{plan.name}</h3>
                {current && <p className="plan-current-tag">Plan actual</p>}
              </header>

              {periodicities.length === 0 ? (
                <>
                  <p className="plan-price">Gratis</p>
                  <p className="plan-period">Sin cobro</p>
                </>
              ) : (
                <dl className="plan-prices">
                  {periodicities.map((periodicity) => (
                    <div key={periodicity}>
                      <dt>{periodicityName(periodicity)}</dt>
                      <dd>{planPriceLabel(plan, periodicity)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <h4>Límites</h4>
              <ul className="plan-benefits">
                {planLimitLines(plan).map((line) => (
                  <li key={line}>
                    <span className="plan-benefit-mark" aria-hidden="true">
                      ✓
                    </span>
                    {line}
                  </li>
                ))}
              </ul>

              <h4>Prestaciones</h4>
              {(plan.benefits ?? []).length === 0 ? (
                <p className="plan-benefits-empty">Sin prestaciones adicionales.</p>
              ) : (
                <ul className="plan-benefits">
                  {(plan.benefits ?? []).map((benefit) => (
                    <li key={benefit.capability}>
                      <span className="plan-benefit-mark" aria-hidden="true">
                        ✓
                      </span>
                      {benefit.label}
                    </li>
                  ))}
                </ul>
              )}

              {renderAction ? <div className="plan-card-action">{renderAction(plan)}</div> : null}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
