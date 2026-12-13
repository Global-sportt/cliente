import type { ReactNode } from 'react';
import type { PlanOffer } from '../../api/subscriptions';
import {
  periodicityName,
  planPriceLabel,
  sortPlans,
} from '../../lib/plans';

/**
 * Comparador de planes compartido por la vista pública y la del dueño.
 *
 * Es una lista de artículos con encabezado por plan: los precios y las
 * prestaciones salen del catálogo de la API, sin cálculos del cliente. El plan
 * actual se marca con `aria-current` y un texto visible.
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
              <p className="plan-price">{planPriceLabel(plan)}</p>
              <p className="plan-period">Facturación {periodicityName(plan.periodicity).toLowerCase()}</p>

              <h4>Prestaciones</h4>
              {plan.benefits.length === 0 ? (
                <p className="plan-benefits-empty">Sin prestaciones adicionales.</p>
              ) : (
                <ul className="plan-benefits">
                  {plan.benefits.map((benefit) => (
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
