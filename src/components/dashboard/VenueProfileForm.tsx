import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  apiMessage,
  establishmentKeys,
  rotateTransferKey,
  updateEstablishment,
  type EstablishmentDetail,
  type EstablishmentPatch,
} from '../../api/establishments';
import { transferKeyUpdateSchema, venueContactSchema } from '../../lib/schemas';

type ContactField = 'address' | 'city' | 'contactPhone';
type ContactErrors = Partial<Record<ContactField, string>>;

interface VenueProfileDraft {
  address: string;
  city: string;
  contactPhone: string;
  transferKey: string;
}

function draftOf(detail: EstablishmentDetail): VenueProfileDraft {
  return {
    address: detail.address ?? '',
    city: detail.city ?? '',
    contactPhone: detail.contactPhone ?? '',
    transferKey: detail.transferKey ?? '',
  };
}

/**
 * Datos de contacto y llave de transferencias de una sede ya existente.
 *
 * Es el destino del checklist de primer acceso: edita solo dirección, ciudad,
 * teléfono y llave de la sede recibida por prop. El resto del perfil (nombre,
 * zona horaria, moneda, políticas, identidad visual) no se envía, así que
 * guardar no puede perder esos campos ni cambiar de sede: la petición usa
 * siempre `establishmentId` y nunca toca la sede activa del panel.
 *
 * Permisos separados, como en el API: `establishment:update` para el contacto
 * y `establishment:transfer-key` para la llave. Sin el segundo, la llave ni
 * siquiera se muestra y el campo queda bloqueado.
 */
export function VenueProfileForm({
  establishmentId,
  detail,
  canEditProfile,
  canEditTransferKey,
  onCancel,
}: {
  establishmentId: string;
  detail: EstablishmentDetail;
  canEditProfile: boolean;
  canEditTransferKey: boolean;
  onCancel?: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<VenueProfileDraft>(() => draftOf(detail));
  const [errors, setErrors] = useState<ContactErrors>({});
  const [keyError, setKeyError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (payload: {
      patch: EstablishmentPatch;
      key: { value: string | null } | null;
    }) => {
      if (Object.keys(payload.patch).length > 0) {
        await updateEstablishment(establishmentId, payload.patch);
      }
      if (payload.key) {
        await rotateTransferKey(establishmentId, payload.key.value);
      }
    },
    onSuccess: async () => {
      setSaved('Datos de la sede actualizados.');
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.detail(establishmentId),
      });
    },
  });

  function update(field: ContactField, value: string) {
    setSaved(null);
    setNotice(null);
    if (mutation.isError) mutation.reset();
    setErrors((current) => ({ ...current, [field]: undefined }));
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function updateKey(value: string) {
    setSaved(null);
    setNotice(null);
    setKeyError(null);
    if (mutation.isError) mutation.reset();
    setDraft((current) => ({ ...current, transferKey: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEditProfile) return;
    setSaved(null);
    setNotice(null);

    const contact = venueContactSchema.safeParse({
      address: draft.address,
      city: draft.city,
      contactPhone: draft.contactPhone,
    });
    if (!contact.success) {
      const next: ContactErrors = {};
      for (const issue of contact.error.issues) {
        const field = issue.path[0] as ContactField | undefined;
        if (field && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});

    // Solo se envía lo que cambió, para no reescribir campos ajenos al paso.
    const patch: EstablishmentPatch = {};
    if (contact.data.address !== (detail.address ?? '').trim()) {
      patch.address = contact.data.address;
    }
    if (contact.data.city !== (detail.city ?? '').trim()) {
      patch.city = contact.data.city;
    }
    if (contact.data.contactPhone !== (detail.contactPhone ?? '').trim()) {
      patch.contactPhone = contact.data.contactPhone;
    }

    let key: { value: string | null } | null = null;
    if (canEditTransferKey) {
      const keyInput = transferKeyUpdateSchema.safeParse(draft.transferKey);
      if (!keyInput.success) {
        setKeyError(keyInput.error.issues[0]?.message ?? 'Llave inválida.');
        return;
      }
      setKeyError(null);
      const currentKey = detail.transferKey ?? '';
      if (keyInput.data !== currentKey.trim()) {
        key = { value: keyInput.data === '' ? null : keyInput.data };
      }
    }

    if (Object.keys(patch).length === 0 && !key) {
      setNotice('No hay cambios para guardar.');
      return;
    }

    mutation.mutate({ patch, key });
  }

  return (
    <form className="dash-card dash-settings" onSubmit={submit}>
      <h2>Datos de la sede</h2>
      <p>
        Dirección, ciudad y teléfono son los que ve el jugador y los que exige
        la guía de primeros pasos. Solo se guarda lo que cambies.
      </p>

      {!canEditProfile ? (
        <p className="field-hint" role="status">
          Tu membresía no tiene permiso para editar los datos de esta sede. Pide
          a un dueño que revise tu acceso.
        </p>
      ) : null}

      <label>
        Dirección
        <input
          value={draft.address}
          maxLength={300}
          disabled={!canEditProfile}
          onChange={(event) => update('address', event.target.value)}
        />
      </label>
      {errors.address ? (
        <span className="dash-form-error" role="alert">
          {errors.address}
        </span>
      ) : null}

      <label>
        Ciudad
        <input
          value={draft.city}
          maxLength={120}
          disabled={!canEditProfile}
          onChange={(event) => update('city', event.target.value)}
        />
      </label>
      {errors.city ? (
        <span className="dash-form-error" role="alert">
          {errors.city}
        </span>
      ) : null}

      <label>
        Teléfono de contacto
        <input
          value={draft.contactPhone}
          maxLength={40}
          disabled={!canEditProfile}
          onChange={(event) => update('contactPhone', event.target.value)}
        />
      </label>
      {errors.contactPhone ? (
        <span className="dash-form-error" role="alert">
          {errors.contactPhone}
        </span>
      ) : null}

      {canEditTransferKey ? (
        <>
          <label>
            Llave de transferencia
            <input
              value={draft.transferKey}
              maxLength={120}
              onChange={(event) => updateKey(event.target.value)}
            />
          </label>
          <span className="field-hint">
            Vacía el campo para quitar la llave. Se muestra al jugador al pagar
            por transferencia.
          </span>
          {keyError ? (
            <span className="dash-form-error" role="alert">
              {keyError}
            </span>
          ) : null}
        </>
      ) : (
        <p className="field-hint" role="status">
          La llave de transferencia solo la edita un dueño con permiso de
          rotación; no se muestra en esta cuenta.
        </p>
      )}

      {notice ? (
        <p className="field-hint" role="status">
          {notice}
        </p>
      ) : null}
      {mutation.isError ? (
        <p className="dash-form-error" role="alert">
          {apiMessage(mutation.error)}
        </p>
      ) : null}
      {saved ? <p className="dash-form-ok">{saved}</p> : null}

      <div className="branding-actions">
        <button
          className="dash-lime"
          type="submit"
          disabled={!canEditProfile || mutation.isPending}
        >
          {mutation.isPending ? 'Guardando…' : 'Guardar datos de la sede'}
        </button>
        {onCancel ? (
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={onCancel}
            disabled={mutation.isPending}
          >
            Cerrar
          </button>
        ) : null}
      </div>
    </form>
  );
}
