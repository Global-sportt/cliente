import { Link } from 'react-router-dom';
import type { FirstAccessStep } from '../../dashboard/firstAccessChecklist';

export interface FirstAccessChecklistProps {
  steps: FirstAccessStep[];
  done: number;
  total: number;
  pending: boolean;
  failed: boolean;
  dismissed: boolean;
  onDismiss: () => void;
  onRestore: () => void;
}

/**
 * Tarjeta de primeros pasos del dueño dentro del panel principal.
 *
 * No bloquea el panel: se puede omitir y el descarte queda guardado por sede.
 * Cuando todos los pasos están cumplidos se retira sola.
 */
export function FirstAccessChecklist({
  steps,
  done,
  total,
  pending,
  failed,
  dismissed,
  onDismiss,
  onRestore,
}: FirstAccessChecklistProps) {
  if (dismissed) {
    return (
      <p className="first-access-restore">
        <button type="button" className="text-link" onClick={onRestore}>
          Mostrar la guía de primeros pasos
        </button>
      </p>
    );
  }

  if (!total || done >= total) return null;

  return (
    <section
      className="dash-card first-access"
      aria-labelledby="first-access-title"
    >
      <div className="dash-card-head odash-panel-head">
        <div>
          <h2 id="first-access-title">Primeros pasos de tu sede</h2>
          <p className="odash-muted">
            {pending
              ? 'Revisando tu sede…'
              : failed
                ? 'No pudimos revisar todos los datos de tu sede.'
                : `${done} de ${total} completados`}
          </p>
        </div>
        <button
          type="button"
          className="button button-ghost button-compact"
          onClick={onDismiss}
        >
          Omitir
        </button>
      </div>

      <ol className="first-access-steps">
        {steps.map((step) => (
          <li
            key={step.id}
            className={step.done ? 'first-access-step is-done' : 'first-access-step'}
          >
            <span className="first-access-mark" aria-hidden="true">
              {step.done ? '✓' : '•'}
            </span>
            <div>
              <Link to={step.href}>{step.label}</Link>
              <p>{step.hint}</p>
            </div>
            <span className="first-access-state">
              {step.done ? 'Listo' : 'Pendiente'}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
