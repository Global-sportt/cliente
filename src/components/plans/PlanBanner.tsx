import { Link } from 'react-router-dom';

/**
 * Aviso del portal del dueño para la capa gratuita.
 *
 * Solo se monta cuando la sede está en el plan `free` y no tiene promociones
 * vigentes; la decisión vive en `shouldShowUpgradeBanner` para poder probarla
 * sin DOM. El texto no promete precios: los planes se ven en `/panel/planes`.
 */
export function PlanBanner({ planName }: { planName: string }) {
  return (
    <section className="plan-banner" aria-labelledby="plan-banner-title">
      <div className="plan-banner-copy">
        <p className="plan-banner-kicker">Plan {planName}</p>
        <h2 id="plan-banner-title">Publica promociones y haz crecer tu sede</h2>
        <p>
          Estás en el plan gratuito y no tienes promociones activas. Compara las
          prestaciones y el precio de cada plan antes de decidir.
        </p>
      </div>
      <Link className="plan-banner-cta" to="/panel/planes">
        Ver planes
      </Link>
    </section>
  );
}
