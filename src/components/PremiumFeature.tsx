import { Link } from 'react-router-dom';
import type { PremiumFeatureInfo } from '../lib/premiumFeatures';

/**
 * Tarjeta de mejora para una función incluida en planes de pago: explica los
 * beneficios en lenguaje de producto y lleva a comparar planes, sin mostrar
 * claves técnicas del contrato.
 */
export function PremiumFeature({
  feature,
  to = '/panel/planes',
}: {
  feature: PremiumFeatureInfo;
  to?: string;
}) {
  return (
    <section className="premium-feature" aria-labelledby="premium-feature-title">
      <h2 id="premium-feature-title">{feature.label}</h2>
      <p>{feature.summary}</p>
      <ul className="premium-feature-benefits">
        {feature.benefits.map((benefit) => (
          <li key={benefit}>{benefit}</li>
        ))}
      </ul>
      <div className="inline-actions">
        <Link className="button button-primary button-compact" to={to}>
          Ver planes y mejorar
        </Link>
      </div>
    </section>
  );
}
