import { presentError } from '../lib/errorPresentation';

export function Alert({ error }: { error: unknown }) {
  if (!error) return null;

  const { message, reasons, traceId } = presentError(error);

  return (
    <div className="alert" role="alert">
      <p>{message}</p>
      {reasons.length > 0 && (
        <ul>
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      {traceId && (
        <p className="alert-trace">
          Si el problema continúa, comparte este código: <code>{traceId}</code>
        </p>
      )}
    </div>
  );
}
