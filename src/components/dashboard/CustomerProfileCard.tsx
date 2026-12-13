import { useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  creditKeys,
  updateCustomerPhoto,
  type CustomerProfile,
} from '../../api/credits';
import { useToast } from '../ToastProvider';
import { dateInTimeZone } from '../../dashboard/venueTime';
import { formatThousandsDotSeparated } from '../../lib/digits';
import { imageFileError, readFileAsDataUrl } from '../../lib/imageUpload';
import { ageLabel } from '../../credits/creditModel';
import { creditErrorMessage } from '../../credits/creditErrors';

function initials(name: string | null, email: string): string {
  const source = name?.trim() || email.trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase() || 'CL';
}

/**
 * Ficha del cliente del crédito: identidad, edad cumplida y foto persistente.
 * La foto se reemplaza desde la misma ficha; la API devuelve la ficha con la
 * URL definitiva y esa respuesta es la que queda en caché.
 */
export function CustomerProfileCard({
  establishmentId,
  customerId,
  fallbackNationalId,
  fallbackName,
  profile,
  loading,
  error,
  canEditPhoto,
  timeZone,
  onRetry,
}: {
  establishmentId: string;
  customerId: string;
  fallbackNationalId: string;
  fallbackName: string | null;
  profile: CustomerProfile | undefined;
  loading: boolean;
  error: unknown;
  canEditPhoto: boolean;
  timeZone: string;
  onRetry: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const name = profile?.displayName?.trim() || fallbackName?.trim() || 'Cliente';
  const nationalId = profile?.nationalId || fallbackNationalId;
  const today = dateInTimeZone(timeZone);
  const photoUrl = profile?.photoUrl ?? null;

  const upload = useMutation({
    mutationFn: (dataUrl: string) =>
      updateCustomerPhoto(establishmentId, customerId, dataUrl),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        creditKeys.customer(establishmentId, customerId),
        updated,
      );
      setPhotoError(null);
      setPhotoMessage('Foto actualizada y guardada en la ficha.');
      toast.success({ title: 'Foto guardada', message: 'La ficha del cliente ya muestra la nueva foto.' });
    },
    onError: (mutationError) => {
      setPhotoMessage(null);
      setPhotoError(creditErrorMessage(mutationError));
    },
  });

  async function onFileChange(file: File | undefined) {
    setPhotoMessage(null);
    setPhotoError(null);
    if (!file) return;
    const invalid = imageFileError(file);
    if (invalid) {
      setPhotoError(invalid);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      upload.mutate(dataUrl);
    } catch (readError) {
      setPhotoError(creditErrorMessage(readError));
    }
  }

  return (
    <article className="customer-profile" aria-labelledby={`${inputId}-title`}>
      <div className="customer-profile-head">
        <h3 id={`${inputId}-title`}>Ficha del cliente</h3>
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
            <dd>{loading && !profile ? 'Cargando…' : ageLabel(profile?.birthDate, today)}</dd>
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

      <div className="customer-photo-actions">
        <input
          ref={inputRef}
          id={inputId}
          className="visually-hidden"
          type="file"
          aria-label="Seleccionar foto del cliente"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            void onFileChange(file);
            // Permite volver a elegir el mismo archivo tras un error.
            event.target.value = '';
          }}
          disabled={!canEditPhoto || upload.isPending || loading}
        />
        <button
          type="button"
          className="button button-ghost button-compact"
          onClick={() => inputRef.current?.click()}
          disabled={!canEditPhoto || upload.isPending || loading}
          aria-describedby={`${inputId}-hint`}
        >
          {upload.isPending ? 'Guardando foto…' : photoUrl ? 'Reemplazar foto' : 'Subir foto'}
        </button>
        <p className="customer-photo-hint" id={`${inputId}-hint`}>
          JPG, PNG o WebP hasta 2 MB. La foto queda guardada en la ficha del cliente.
        </p>
      </div>

      {!canEditPhoto ? (
        <p className="customer-photo-hint">Tu grupo puede consultar la ficha, pero no cambiarla.</p>
      ) : null}
      {photoMessage ? (
        <p className="dash-form-ok" role="status">{photoMessage}</p>
      ) : null}
      {photoError ? (
        <p className="dash-form-error" role="alert">{photoError}</p>
      ) : null}
    </article>
  );
}
