import { Link } from 'react-router-dom';

type MembershipsLoadErrorProps = {
  onRetry: () => void;
  title?: string;
  description?: string;
};

/** Estado de error al cargar membresías del usuario (reintento sin asumir sedes vacías). */
export function MembershipsLoadError({
  onRetry,
  title = 'No pudimos cargar tu cuenta',
  description = 'Comprueba tu conexión e intenta de nuevo. No redirigimos al registro de sede hasta confirmar tus membresías.',
}: MembershipsLoadErrorProps) {
  return (
    <main className="page-loader memberships-load-error" role="alert">
      <h1>{title}</h1>
      <p>{description}</p>
      <button className="button button-primary" type="button" onClick={onRetry}>
        Reintentar
      </button>
      <Link className="text-link" to="/cuenta">
        Ir a mi cuenta
      </Link>
    </main>
  );
}
