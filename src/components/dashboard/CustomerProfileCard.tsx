import { useId } from 'react';
import type { CustomerProfile } from '../../api/credits';
import { dateInTimeZone } from '../../dashboard/venueTime';
import { formatThousandsDotSeparated } from '../../lib/digits';
import { ageLabel } from '../../credits/creditModel';
import { creditErrorMessage } from '../../credits/creditErrors';

function initials(name: string | null, email: string): string {
  const source = name?.trim() || email.trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase() || 'CL';
}

/**
 * Ficha del cliente del crédito: identidad, edad cumplida y foto.
 *
 * La sede sólo consulta: la foto (`avatarUrl` del listado de clientes) y los
 * datos personales los administra el cliente desde su propio perfil (`mtuf`,
 * `POST /me/uploads/avatar` + `PATCH /me/profile`). El operador nunca edita la
 * foto ni la edad del deudor.
 */
export function CustomerProfileCard({
  fallbackNationalId,
  fallbackName,
  profile,
  loading,
  error,
  timeZone,
  onRetry,
}: {
  fallbackNationalId: string;
  fallbackName: string | null;
  profile: CustomerProfile | undefined;
  loading: boolean;
  error: unknown;
  timeZone: string;
  onRetry: () => void;
}) {
  const titleId = useId();

  const name = profile?.displayName?.trim() || fallbackName?.trim() || 'Cliente';
  const nationalId = profile?.nationalId || fallbackNationalId;
  const today = dateInTimeZone(timeZone);
  const photoUrl = profile?.photoUrl ?? null;
  const birthDate = profile?.birthDate ?? null;

  return (
    <article className="customer-profile" aria-labelledby={`${titleId}-title`}>
      <div className="customer-profile-head">
        <h3 id={`${titleId}-title`}>Ficha del cliente</h3>
        {loading ? <span className="dash-pill">Cargando…</span> : null}
      </div>

      {error ? (
        <div className="dash-form-error" role="alert">
          <p>{creditErrorMessage(error)}</p>
          <button
            type="button"
            className="button button-ghost button-compact"
            onClick={onRetry}
          >
            Reintentar
          </button>
        </div>
      ) : null}

      <div className="customer-profile-main">
        <div className="customer-photo-wrap">
          {photoUrl ? (
            <img
              className="customer-photo"
              src={photoUrl}
              alt={`Foto de ${name}`}
              width={96}
              height={96}
            />
          ) : (
            <span className="customer-photo customer-photo-fallback" aria-hidden="true">
              {initials(name, profile?.email ?? '')}
            </span>
          )}
          {!photoUrl && !loading ? (
            <span className="visually-hidden">El cliente aún no tiene foto registrada.</span>
          ) : null}
        </div>

        <dl className="customer-facts">
          <div>
            <dt>Nombre</dt>
            <dd>{name}</dd>
          </div>
          <div>
            <dt>Cédula</dt>
            <dd>
              {nationalId
                ? formatThousandsDotSeparated(nationalId)
                : 'Sin registrar'}
            </dd>
          </div>
          <div>
            <dt>Edad cumplida</dt>
            <dd>
              {loading && !profile
                ? 'Cargando…'
                : birthDate
                  ? ageLabel(birthDate, today)
                  : 'Sin registrar'}
            </dd>
          </div>
          <div>
            <dt>Correo</dt>
            <dd>{profile?.email?.trim() || 'Sin registrar'}</dd>
          </div>
          <div>
            <dt>Teléfono</dt>
            <dd>{profile?.phone?.trim() || 'Sin registrar'}</dd>
          </div>
        </dl>
      </div>

      {error ? null : (
        <p className="customer-photo-hint">
          La foto y los datos personales los administra el cliente desde su perfil; la
          sede solo los consulta.
        </p>
      )}
    </article>
  );
}
