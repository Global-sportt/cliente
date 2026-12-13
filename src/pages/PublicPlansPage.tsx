import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ApiError, shouldRetry } from '../api/client';
import { apiMessage } from '../api/establishments';
import {
  fetchPlanCatalog,
  subscriptionKeys,
} from '../api/subscriptions';
import logo from '../assets/logo.png';
import { PlanComparison } from '../components/plans/PlanComparison';

const isMissingEndpoint = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 404 || error.status === 501);

/** Comparador público: sin sesión, con el catálogo que publica la API. */
export function PublicPlansPage() {
  const catalog = useQuery({
    queryKey: subscriptionKeys.catalog(),
    queryFn: fetchPlanCatalog,
    retry: (failureCount, error) =>
      isMissingEndpoint(error) ? false : shouldRetry(failureCount, error),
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
            <Link className="button-primary header-cta" to="/registro">
              Crear cuenta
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
              Compara precio, periodicidad y prestaciones. Si ya tienes cuenta,
              entra al panel para ver y cambiar tu plan actual.
            </p>
          </header>

          {catalog.isPending && <p className="dash-empty">Cargando planes…</p>}

          {catalog.error && isMissingEndpoint(catalog.error) && (
            <p className="dash-empty" role="status">
              La API todavía no publica el catálogo de planes. No mostramos
              precios inventados; vuelve a intentarlo más tarde.
            </p>
          )}

          {catalog.error && !isMissingEndpoint(catalog.error) && (
            <p className="dash-form-error" role="alert">
              {apiMessage(catalog.error)}
            </p>
          )}

          {catalog.data && (
            <PlanComparison plans={catalog.data.plans} label="Catálogo público de planes" />
          )}

          <p className="plan-public-foot">
            <Link className="header-link" to="/login">
              Ya tengo cuenta
            </Link>
            {' · '}
            <Link className="header-link" to="/registro">
              Registrar mi establecimiento
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
