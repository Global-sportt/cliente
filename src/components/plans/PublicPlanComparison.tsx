import { Link } from 'react-router-dom';
import type { PublicPlanOffer } from '../../api/subscriptions';
import { periodicityName, planPeriodicities, planPriceLabel } from '../../lib/plans';

/** Ruta pública del alta de establecimiento. */
export const CREATE_ESTABLISHMENT_PATH = '/crear-establecimiento';

/**
 * Comparador público de planes.
 *
 * Consume `GET /public/plans`: precios por periodicidad (Free llega con
 * `prices: null`) y las prestaciones que publica la API. No pinta límites
 * numéricos porque el contrato público no los envía, ni calcula importes.
 */
export function PublicPlanComparison({ plans }: { plans: readonly PublicPlanOffer[] }) {
  if (plans.length === 0) {
    return (
      <p className="dash-empty">
        La API todavía no publica el catálogo de planes. Vuelve a intentarlo más tarde.
      </p>
    );
  }

  return (
    <ul className="plan-grid" aria-label="Catálogo público de planes">
      {plans.map((plan) => {
        const periodicities = planPeriodicities(plan);
        return (
          <li key={plan.id}>
            <article className="plan-card" aria-labelledby={`public-plan-${plan.id}-name`}>
              <header className="plan-card-head">
                <h3 id={`public-plan-${plan.id}-name`}>{plan.name}</h3>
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

              <div className="plan-card-action">
                <Link className="dash-lime" to={CREATE_ESTABLISHMENT_PATH}>
                  Crear mi establecimiento
                </Link>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
