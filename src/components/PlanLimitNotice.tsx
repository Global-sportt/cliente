import { Link } from 'react-router-dom';
import { planLimitMessage, planLimitProblem } from '../lib/planLimit';

/**
 * Bloqueo por límite de plan: explica el cupo y lleva a comparar planes.
 * Devuelve `null` cuando el error no es `PLAN_LIMIT_REACHED`.
 */
export function PlanLimitNotice({
  error,
  to = '/panel/planes',
}: {
  error: unknown;
  to?: string;
}) {
  if (!planLimitProblem(error)) return null;
  const message = planLimitMessage(error);
  if (!message) return null;

  return (
    <div className="alert plan-limit-notice" role="alert">
      <p>{message}</p>
      <div className="inline-actions">
        <Link className="button button-primary button-compact" to={to}>
          Ver planes
        </Link>
      </div>
    </div>
  );
}
