import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { shouldRetry } from '../api/client';
import { apiMessage } from '../api/establishments';
import { fetchPublicPlanCatalog, subscriptionKeys } from '../api/subscriptions';
import logo from '../assets/logo.png';
import {
  CREATE_ESTABLISHMENT_PATH,
  PublicPlanComparison,
} from '../components/plans/PublicPlanComparison';
import { planEndpointFailure } from '../lib/plans';

const MISSING_CATALOG_MESSAGE =
  'La API todavía no publica el catálogo de planes. No mostramos precios inventados; vuelve a intentarlo más tarde.';

const SERVER_CATALOG_MESSAGE =
  'La API respondió con un error al leer los planes. No mostramos precios inventados; inténtalo de nuevo en unos segundos.';

/**
 * Catálogo público de planes (`/planes`).
 *
 * Anónimo: pide `GET /public/plans`, el catálogo comercial sin datos de la
 * sede. Muestra precio por periodicidad y prestaciones tal como llegan; sin
 * catálogo no inventa importes y remite al alta de establecimiento.
 */
export function PublicPlansPage() {
  const catalog = useQuery({
    queryKey: subscriptionKeys.publicCatalog(),
    queryFn: fetchPublicPlanCatalog,
    retry: (failureCount, error) =>
      planEndpointFailure(error) ? false : shouldRetry(failureCount, error),
    staleTime: 5 * 60_000,
  });

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/" className="wordmark wordmark-dark" aria-label="Global Sport">
            <img className="wordmark-logo" src={logo} alt="" />
          </Link>
          <div className="app-header-actions">
            <Link className="header-link" to="/login">
              Iniciar sesión
            </Link>
            <Link className="button-primary header-cta" to={CREATE_ESTABLISHMENT_PATH}>
              Crear establecimiento
            </Link>
          </div>
        </div>
      </header>

      <main className="app-main">
        <section className="panel plan-public" aria-labelledby="public-plans-title">
          <header className="plan-public-head">
            <p className="plan-banner-kicker">Planes</p>
            <h1 id="public-plans-title">Elige cómo quieres hacer crecer tu sede</h1>
            <p>
              Compara el precio por periodicidad y las prestaciones de cada plan.
              El catálogo lo publica la API; no calculamos importes ni inventamos
              límites.
            </p>
          </header>

          {catalog.isPending && <p className="dash-empty">Cargando planes…</p>}

          {catalog.error && planEndpointFailure(catalog.error) === 'missing' && (
            <p className="dash-empty" role="status">
              {MISSING_CATALOG_MESSAGE}
            </p>
          )}

          {catalog.error && planEndpointFailure(catalog.error) === 'server' && (
            <p className="dash-empty" role="status">
              {SERVER_CATALOG_MESSAGE}
            </p>
          )}

          {catalog.error && !planEndpointFailure(catalog.error) && (
            <p className="dash-form-error" role="alert">
              {apiMessage(catalog.error)}
            </p>
          )}

          {catalog.data && <PublicPlanComparison plans={catalog.data.plans} />}

          <p className="plan-public-foot">
            <Link className="header-link" to={CREATE_ESTABLISHMENT_PATH}>
              Crear mi establecimiento
            </Link>
            {' · '}
            <Link className="header-link" to="/login">
              Ya tengo cuenta
            </Link>
            {' · '}
            <Link className="header-link" to="/panel/planes">
              Ver mi plan en el panel
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
