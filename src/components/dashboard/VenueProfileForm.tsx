import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  apiMessage,
  establishmentKeys,
  rotateTransferKey,
  updateEstablishment,
  type EstablishmentDetail,
  type EstablishmentPatch,
} from '../../api/establishments';
import {
  assertSessionScope,
  currentSessionScope,
  type SessionScope,
} from '../../api/sessionScope';
import { transferKeyUpdateSchema, venueContactSchema } from '../../lib/schemas';

type ContactField = 'address' | 'city' | 'contactPhone';
type ContactErrors = Partial<Record<ContactField, string>>;
type ContactDirty = Record<ContactField, boolean>;

const CONTACT_FIELDS: readonly ContactField[] = [
  'address',
  'city',
  'contactPhone',
];

const NO_DIRTY: ContactDirty = {
  address: false,
  city: false,
  contactPhone: false,
};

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
 * Cada campo editado se compara contra la última base conocida del servidor:
 * si un refetch trae cambios ajenos (por ejemplo otra ciudad), guardar la
 * dirección no los revierte porque solo viajan los campos que tocó la persona.
 * Un fallo de la llave después de guardar el contacto refresca el detalle para
 * que el reintento no reenvíe el contacto ya escrito.
 *
 * Permisos separados, como en el API: `establishment:update` para el contacto
 * y `establishment:transfer-key` para la llave. Sin el segundo, la llave ni
 * siquiera se muestra; con el segundo y sin el primero, rotar la llave sigue
 * siendo posible.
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
  const [base, setBase] = useState<VenueProfileDraft>(() => draftOf(detail));
  const [draft, setDraft] = useState<VenueProfileDraft>(() => draftOf(detail));
  const [dirty, setDirty] = useState<ContactDirty>(NO_DIRTY);
  const [keyDirty, setKeyDirty] = useState(false);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [keyError, setKeyError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  // El efecto de sincronización corre solo cuando cambia el detalle; los
  // borradores sucios se leen por ref para no pisar lo que la persona escribe.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const keyDirtyRef = useRef(keyDirty);
  keyDirtyRef.current = keyDirty;

  useEffect(() => {
    const next = draftOf(detail);
    const dirtyNow = dirtyRef.current;
    const keyDirtyNow = keyDirtyRef.current;
    setBase(next);
    setDraft((current) => ({
      address: dirtyNow.address ? current.address : next.address,
      city: dirtyNow.city ? current.city : next.city,
      contactPhone: dirtyNow.contactPhone
        ? current.contactPhone
        : next.contactPhone,
      transferKey: keyDirtyNow ? current.transferKey : next.transferKey,
    }));
  }, [detail]);

  const mutation = useMutation({
    mutationFn: async (payload: {
      patch: EstablishmentPatch;
      key: { value: string | null } | null;
      startedBy: SessionScope;
    }) => {
      assertSessionScope(payload.startedBy);
      let result: EstablishmentDetail | undefined;
      let patchSaved = false;
      if (Object.keys(payload.patch).length > 0) {
        result = await updateEstablishment(establishmentId, payload.patch);
        patchSaved = true;
      }
      if (payload.key) {
        try {
          // El PUT de la llave no se encadena si la sesión cambió después del
          // PATCH o si un 401 tardío ya pertenece a otra cuenta.
          assertSessionScope(payload.startedBy);
          result = await rotateTransferKey(establishmentId, payload.key.value);
        } catch (error) {
          // El contacto quedó guardado: refresca la base para que el
          // reintento de la llave no vuelva a escribir esos campos.
          if (patchSaved) {
            await queryClient.invalidateQueries({
              queryKey: establishmentKeys.detail(establishmentId),
            });
          }
          throw error;
        }
      }
      return result;
    },
    onSuccess: async (updated) => {
      if (updated) {
        const next = draftOf(updated);
        setBase(next);
        setDraft(next);
      }
      setDirty(NO_DIRTY);
      setKeyDirty(false);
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
    setDirty((current) => ({ ...current, [field]: true }));
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function updateKey(value: string) {
    setSaved(null);
    setNotice(null);
    setKeyError(null);
    if (mutation.isError) mutation.reset();
    setKeyDirty(true);
    setDraft((current) => ({ ...current, transferKey: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEditProfile && !canEditTransferKey) return;
    setSaved(null);
    setNotice(null);

    // Solo se valida y se envía lo que la persona editó. Un refetch puede
    // traer otra ciudad mientras se corrige la dirección; esa ciudad no es un
    // cambio local y no debe viajar en el PATCH.
    const patch: EstablishmentPatch = {};
    if (canEditProfile) {
      const nextErrors: ContactErrors = {};
      for (const field of CONTACT_FIELDS) {
        if (!dirty[field]) continue;
        const parsed = venueContactSchema.shape[field].safeParse(draft[field]);
        if (!parsed.success) {
          nextErrors[field] =
            parsed.error.issues[0]?.message ?? 'Dato inválido.';
          continue;
        }
        if (parsed.data !== (base[field] ?? '').trim()) {
          patch[field] = parsed.data;
        }
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }
      setErrors({});
    } else {
      setErrors({});
    }

    let key: { value: string | null } | null = null;
    if (canEditTransferKey && keyDirty) {
      const keyInput = transferKeyUpdateSchema.safeParse(draft.transferKey);
      if (!keyInput.success) {
        setKeyError(keyInput.error.issues[0]?.message ?? 'Llave inválida.');
        return;
      }
      setKeyError(null);
      if (keyInput.data !== (base.transferKey ?? '').trim()) {
        key = { value: keyInput.data === '' ? null : keyInput.data };
      }
    }

    if (Object.keys(patch).length === 0 && !key) {
      setNotice('No hay cambios para guardar.');
      return;
    }

    mutation.mutate({ patch, key, startedBy: currentSessionScope() });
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
          disabled={!canEditProfile || mutation.isPending}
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
          disabled={!canEditProfile || mutation.isPending}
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
          disabled={!canEditProfile || mutation.isPending}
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
              disabled={mutation.isPending}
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
          disabled={
            (!canEditProfile && !canEditTransferKey) || mutation.isPending
          }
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
