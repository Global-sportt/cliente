import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import {
  assertSessionScope,
  currentSessionScope,
  type SessionScope,
} from '../../api/sessionScope';
import {
  createSpace,
  establishmentKeys,
  replaceOperatingHours,
  updateSpace,
  type SpaceInput,
  type SpaceStatus,
  type SpaceSummary,
} from '../../api/establishments';
import {
  SPACE_IMAGE_ACCEPT,
  uploadSpaceImage,
  validateImageFile,
} from '../../api/uploads';
import {
  defaultCourtWeek,
  parseImageChoice,
  planOperatingHours,
  WEEKDAY_NAMES,
  weekFromHours,
  type CourtDayDraft,
} from '../../dashboard/courtSchedule';
import { courtPhotoSrc } from '../../dashboard/model';
import { usePermissions } from '../../auth/usePermissions';
import { Alert } from '../Alert';
import { Field } from '../Field';

const SPACE_STATUS_LABELS: Record<SpaceStatus, string> = {
  active: 'Activa',
  inactive: 'Inactiva',
  maintenance: 'Mantenimiento',
};

const STATUS_OPTIONS: SpaceStatus[] = ['active', 'maintenance', 'inactive'];

interface SpaceFormValues {
  name: string;
  sport: string;
  slotMinutes: string;
  bufferMinutes: string;
  basePrice: string;
  status: SpaceStatus;
  imageUrl: string;
}

type SpaceFormField = keyof SpaceFormValues;
type SpaceFormErrors = Partial<Record<SpaceFormField | 'week', string>> &
  Record<string, string | undefined>;

function initialValues(space: SpaceSummary | null): SpaceFormValues {
  return {
    name: space?.name ?? '',
    sport: space?.sport ?? '',
    slotMinutes: String(space?.slotMinutes ?? 60),
    bufferMinutes: String(space?.bufferMinutes ?? 0),
    basePrice:
      space?.basePriceMinor !== null && space?.basePriceMinor !== undefined
        ? (Number(space.basePriceMinor) / 100).toFixed(2)
        : '',
    status: space?.status ?? 'active',
    imageUrl: space?.presentationImageUrl ?? '',
  };
}

/**
 * The API stores money in minor units. The form works in major units so the
 * operator types `45000`, not `4500000`.
 */
function toMinorUnits(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

function buildSpaceInput(values: SpaceFormValues): {
  errors: SpaceFormErrors;
  input: SpaceInput | null;
} {
  const errors: SpaceFormErrors = {};

  const name = values.name.trim();
  if (!name) {
    errors.name = 'El nombre de la cancha es obligatorio.';
  } else if (name.length > 80) {
    errors.name = 'El nombre no puede superar 80 caracteres.';
  }

  const sport = values.sport.trim();
  if (!sport) {
    errors.sport = 'El deporte es obligatorio.';
  } else if (sport.length > 40) {
    errors.sport = 'El deporte no puede superar 40 caracteres.';
  }

  const slotMinutes = Number(values.slotMinutes);
  if (!Number.isInteger(slotMinutes) || slotMinutes < 15 || slotMinutes > 240) {
    errors.slotMinutes = 'Debe ser un entero entre 15 y 240 minutos.';
  }

  const bufferMinutes = Number(values.bufferMinutes);
  if (!Number.isInteger(bufferMinutes) || bufferMinutes < 0 || bufferMinutes > 120) {
    errors.bufferMinutes = 'Debe ser un entero entre 0 y 120 minutos.';
  }

  const rawPrice = values.basePrice.trim();
  let basePriceMinor: number | undefined;
  if (rawPrice) {
    const parsed = toMinorUnits(rawPrice);
    if (parsed === null) {
      errors.basePrice =
        'Ingresa un monto mayor que cero, con máximo dos decimales.';
    } else {
      basePriceMinor = parsed;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors, input: null };
  }

  const input: SpaceInput = {
    name,
    sport,
    slotMinutes,
    bufferMinutes,
    status: values.status,
  };
  if (basePriceMinor !== undefined) input.basePriceMinor = basePriceMinor;

  return { errors, input };
}

function serverFieldErrors(error: unknown): SpaceFormErrors {
  if (!(error instanceof ApiError) || !Array.isArray(error.problem.details)) {
    return {};
  }

  const fieldByApiName: Record<string, SpaceFormField> = {
    name: 'name',
    sport: 'sport',
    slotMinutes: 'slotMinutes',
    bufferMinutes: 'bufferMinutes',
    basePriceMinor: 'basePrice',
    status: 'status',
    presentationImageUrl: 'imageUrl',
  };

  const errors: SpaceFormErrors = {};
  for (const entry of error.problem.details) {
    if (!entry || typeof entry !== 'object') continue;
    const issue = entry as { field?: unknown };
    if (typeof issue.field !== 'string') continue;
    const field = fieldByApiName[issue.field];
    if (!field || errors[field]) continue;
    errors[field] = 'Revisa este campo.';
  }
  if (error.problem.details.some((entry) =>
    entry && typeof entry === 'object' && (entry as { field?: unknown }).field === 'hours',
  )) {
    errors.week = 'Revisa la grilla de horarios.';
  }
  return errors;
}

/**
 * `true` si la operación sigue perteneciendo a la sesión que la inició. Se usa
 * antes y después de cada paso que espera (una escritura, la subida o una
 * invalidación de caché que dispara refetches) para no cerrar el formulario
 * como guardado bajo otra cuenta.
 */
function sameSession(startedBy: SessionScope): boolean {
  try {
    assertSessionScope(startedBy);
    return true;
  } catch {
    return false;
  }
}

export interface CourtFormProps {
  establishmentId: string;
  currency: string;
  space: SpaceSummary | null;
  onClose: () => void;
  onSaved: (space: SpaceSummary) => void;
}

/**
 * Shared create/edit form for a court: basic data, optional cover photo and the
 * weekly grid. The API keeps the photo and the schedule in separate endpoints,
 * so the mutation composes POST/PATCH + PUT and is safe to retry: a retried
 * create reuses the space that already made it to the server.
 */
export function CourtForm({
  establishmentId,
  currency,
  space,
  onClose,
  onSaved,
}: CourtFormProps) {
  const queryClient = useQueryClient();
  const { requirePermission } = usePermissions(establishmentId);
  // La API exige space:create/space:update para la cancha y schedule:manage
  // para la grilla. Sin el permiso no se pinta el control: no se ofrece una
  // acción que terminaría en 403.
  const canWrite = space
    ? requirePermission('space:update')
    : requirePermission('space:create');
  const canSchedule = requirePermission('schedule:manage');
  const canUpload = requirePermission('establishment:update');

  const [values, setValues] = useState<SpaceFormValues>(() =>
    initialValues(space),
  );
  const [week, setWeek] = useState<CourtDayDraft[]>(() =>
    space ? weekFromHours(space.operatingHours) : defaultCourtWeek(),
  );
  const [errors, setErrors] = useState<SpaceFormErrors>({});
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  // El error del archivo es independiente del campo URL: sobrevive al envío
  // para que el dueño vea por qué su imagen no se subió.
  const [photoError, setPhotoError] = useState<string | null>(null);
  const createdRef = useRef<SpaceSummary | null>(null);

  // El alta parcial pertenece a esta sede: si el formulario se reutiliza con
  // otra sede, la cancha creada a medias no se PATCHea bajo la sede nueva.
  useEffect(() => {
    createdRef.current = null;
  }, [establishmentId]);

  const mutation = useMutation({
    mutationFn: async (input: {
      values: SpaceFormValues;
      hours: CourtDayDraft[];
      imageUrl: string;
      file: File | null;
      /** Sesión que envió el formulario: cada paso posterior se ata a ella. */
      startedBy: SessionScope;
    }) => {
      const { startedBy } = input;
      // Cada paso del alta (POST, foto firmada, PATCH y grilla) se comprueba
      // contra la sesión que envió el formulario: un 401 tardío no encadena el
      // siguiente paso bajo otra cuenta.
      assertSessionScope(startedBy);
      const built = buildSpaceInput(input.values);
      if (!built.input) throw new Error('Datos incompletos.');
      // Con archivo elegido la URL anterior no cuenta: no se valida ni decide
      // nada, porque la foto la reemplaza la subida.
      const image = parseImageChoice(input.file ? '' : input.imageUrl);
      if (image.error) throw new Error(image.error);
      const grid = canSchedule
        ? planOperatingHours(input.hours, space?.operatingHours ?? [], {
            allowEmptyWeek: space !== null,
          })
        : null;
      if (grid && Object.keys(grid.errors).length > 0) {
        throw new Error('Datos incompletos.');
      }

      let saved = space ?? createdRef.current;
      if (!saved) {
        const created = await createSpace(establishmentId, built.input);
        // Un alta que vuelve con otra sesión no se adopta como propia: no se
        // guarda en `createdRef` ni se PATCHea en el reintento.
        assertSessionScope(startedBy);
        saved = created;
        createdRef.current = created;
      } else {
        // Reintento de un alta parcial: la cancha ya existe, así que las
        // correcciones del formulario se guardan con un PATCH de la misma sede.
        assertSessionScope(startedBy);
        saved = await updateSpace(establishmentId, saved.id, built.input);
        assertSessionScope(startedBy);
      }

      // La imagen es update-only en la API: una cancha nueva la recibe con un
      // PATCH inmediato para que un fallo de imagen se pueda reintentar solo.
      if (input.file) {
        // La carga la firma el servicio de gestión y el objeto queda en la
        // ruta de la sede; guardamos la URL pública que devuelve el ticket.
        // El PUT firmado no pasa por el cliente del portal, así que el cambio
        // de sesión durante la subida solo lo ve este control: la URL pública
        // no se escribe en la cancha bajo otra sesión.
        assertSessionScope(startedBy);
        const publicUrl = await uploadSpaceImage(
          establishmentId,
          saved.id,
          input.file,
        );
        assertSessionScope(startedBy);
        saved = await updateSpace(establishmentId, saved.id, {
          presentationImageUrl: publicUrl,
        });
      } else if (image.choice.kind === 'custom') {
        if (saved.presentationImageUrl !== image.choice.url) {
          assertSessionScope(startedBy);
          saved = await updateSpace(establishmentId, saved.id, {
            presentationImageUrl: image.choice.url,
          });
        }
      } else if (space?.presentationImageUrl) {
        assertSessionScope(startedBy);
        saved = await updateSpace(establishmentId, saved.id, {
          presentationImageUrl: null,
        });
      }

      if (canSchedule && grid?.changed && grid.hours.length > 0) {
        assertSessionScope(startedBy);
        await replaceOperatingHours(establishmentId, saved.id, grid.hours);
      }

      // Último paso tardío: la grilla ya viajó, pero un cambio de sesión aquí
      // todavía impide cerrar el formulario como guardado.
      assertSessionScope(startedBy);
      return saved;
    },
    onSuccess: async (saved, input) => {
      // La cancha quedó en la API, pero este formulario ya no pertenece a la
      // sesión que la guardó: no se invalida la lista ni se cierra como
      // guardada.
      if (!sameSession(input.startedBy)) return;
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.spaces(establishmentId),
      });
      // La invalidación dispara refetches: si la sesión cambió mientras
      // viajaban, la disponibilidad no se pide bajo la cuenta nueva.
      if (!sameSession(input.startedBy)) return;
      // Guardar la grilla o la tarifa cambia las franjas que la API devuelve:
      // la disponibilidad cacheada de esta cancha (todas las fechas) deja de
      // valer, incluso cuando ya era la cancha seleccionada en la página y no
      // hay cambio de selección que la refresque.
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.availabilityForSpace(
          establishmentId,
          saved.id,
        ),
      });
      // Último paso tardío: la caché ya quedó invalidada, pero cerrar el
      // formulario como guardado es del envío original, no de la sesión nueva.
      if (!sameSession(input.startedBy)) return;
      onSaved(saved);
    },
  });

  const serverErrors = useMemo(
    () => serverFieldErrors(mutation.error),
    [mutation.error],
  );

  const fieldError = (field: SpaceFormField) =>
    errors[field] ?? serverErrors[field];

  function update<K extends SpaceFormField>(
    field: K,
    value: SpaceFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (mutation.isError) mutation.reset();
  }

  function updateDay(dayOfWeek: number, patch: Partial<CourtDayDraft>) {
    setWeek((current) =>
      current.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day,
      ),
    );
    setErrors((current) => ({ ...current, [`day-${dayOfWeek}`]: undefined, week: undefined }));
    if (mutation.isError) mutation.reset();
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canWrite) return;
    const result = buildSpaceInput(values);
    const image = parseImageChoice(photoFile ? '' : values.imageUrl);
    // La grilla se valida siempre contra lo que la cancha ya tenía: los días
    // que el dueño no tocó conservan sus ventanas (incluidas las que el
    // formulario no muestra) y no se reemplazan al guardar otro campo.
    // Sin schedule:manage la grilla no se toca ni se valida.
    const grid = canSchedule
      ? planOperatingHours(week, space?.operatingHours ?? [], {
          allowEmptyWeek: space !== null,
        })
      : { errors: {}, hours: [], changed: false };
    const nextErrors: SpaceFormErrors = {
      ...result.errors,
      ...grid.errors,
    };
    if (image.error) nextErrors.imageUrl = image.error;
    setErrors(nextErrors);
    if (!result.input || image.error || Object.keys(grid.errors).length > 0) {
      return;
    }
    // La marca se toma al enviar, no al construir la mutación: el reintento
    // conserva la sesión del envío original.
    mutation.mutate({
      values,
      hours: week,
      imageUrl: values.imageUrl,
      file: photoFile,
      startedBy: currentSessionScope(),
    });
  };

  const choosePhoto = (file: File | null) => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoError(null);
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.ok) {
      setPhotoError(validation.error);
      return;
    }
    setPhotoFile(file);
    // Vista previa local del archivo elegido; el navegador puede no soportar
    // object URLs (jsdom), en cuyo caso se conserva la imagen actual.
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const preview = photoPreview ?? (values.imageUrl.trim() || courtPhotoSrc());
  const photoFieldError = photoError ?? fieldError('imageUrl');
  const retry = () => {
    if (mutation.variables) mutation.mutate(mutation.variables);
  };

  if (!canWrite) {
    return (
      <div className="dash-card space-form">
        <div className="dash-card-head">
          <h2>{space ? 'Editar cancha' : 'Nueva cancha'}</h2>
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={onClose}
          >
            Cerrar
          </button>
        </div>
        <p className="field-hint" role="status">
          Tu membresía no tiene permiso para {space ? 'editar' : 'crear'}{' '}
          canchas en esta sede. Pide a un dueño que revise tu acceso.
        </p>
      </div>
    );
  }

  return (
    <form className="dash-card space-form" onSubmit={handleSubmit} noValidate>
      <div className="dash-card-head">
        <h2>{space ? 'Editar cancha' : 'Nueva cancha'}</h2>
        <button
          className="button button-ghost button-compact"
          type="button"
          onClick={onClose}
          disabled={mutation.isPending}
        >
          Cerrar
        </button>
      </div>

      <Alert error={mutation.error} />
      {mutation.isError && (
        <div className="inline-actions">
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={retry}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>
      )}

      <div className="form-grid">
        <Field
          label="Nombre de la cancha"
          name="space-name"
          value={values.name}
          onChange={(event) => update('name', event.target.value)}
          error={fieldError('name')}
          maxLength={80}
          autoComplete="off"
          placeholder="Cancha Norte"
        />
        <Field
          label="Deporte"
          name="space-sport"
          value={values.sport}
          onChange={(event) => update('sport', event.target.value)}
          error={fieldError('sport')}
          maxLength={40}
          autoComplete="off"
          placeholder="Fútbol, pádel, tenis…"
        />
        <Field
          label="Duración de la franja (min)"
          name="space-slot-minutes"
          type="number"
          min={15}
          max={240}
          step={5}
          value={values.slotMinutes}
          onChange={(event) => update('slotMinutes', event.target.value)}
          error={fieldError('slotMinutes')}
          hint="Entre 15 y 240 minutos."
        />
        <Field
          label="Buffer entre franjas (min)"
          name="space-buffer-minutes"
          type="number"
          min={0}
          max={120}
          step={5}
          value={values.bufferMinutes}
          onChange={(event) => update('bufferMinutes', event.target.value)}
          error={fieldError('bufferMinutes')}
          hint="Tiempo de limpieza entre reservas."
        />
        <Field
          label={`Tarifa base por hora (${currency})`}
          name="space-base-price"
          inputMode="decimal"
          value={values.basePrice}
          onChange={(event) => update('basePrice', event.target.value)}
          error={fieldError('basePrice')}
          hint={
            space
              ? 'Déjala vacía para conservar la tarifa actual.'
              : 'Opcional. Se guarda en unidades menores.'
          }
          placeholder="45000"
        />
        <div className="field">
          <label htmlFor="space-status">Estado</label>
          <select
            id="space-status"
            name="space-status"
            value={values.status}
            onChange={(event) =>
              update('status', event.target.value as SpaceStatus)
            }
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {SPACE_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          <span className="field-hint">
            Mantenimiento e inactiva no eliminan reservas existentes.
          </span>
        </div>
        <div className="field field-span">
          <label htmlFor="space-image-url">Foto de la cancha</label>
          <div className="court-image-field">
            <img className="court-image-preview" src={preview} alt="" />
            <div>
              {canUpload ? (
                <input
                  id="space-image-file"
                  name="space-image-file"
                  type="file"
                  accept={SPACE_IMAGE_ACCEPT}
                  aria-label="Subir foto de la cancha"
                  aria-invalid={Boolean(photoFieldError) || undefined}
                  aria-describedby={
                    photoFieldError ? 'space-image-error' : undefined
                  }
                  onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)}
                />
              ) : (
                <span className="field-hint">
                  Necesitas establishment:update para subir la foto.
                </span>
              )}
              <input
                id="space-image-url"
                name="space-image-url"
                value={values.imageUrl}
                onChange={(event) => {
                  setPhotoFile(null);
                  setPhotoPreview(null);
                  setPhotoError(null);
                  update('imageUrl', event.target.value);
                }}
                aria-invalid={Boolean(photoFieldError) || undefined}
                aria-describedby={
                  photoFieldError ? 'space-image-error' : undefined
                }
                placeholder="https://cdn.example.com/cancha.jpg"
                maxLength={500}
              />
              <span className="field-hint">
                {photoFile
                  ? 'La imagen elegida se sube a la API al guardar y reemplaza la URL.'
                  : 'Opcional: sube JPG, PNG o WebP de hasta 20 MB, o pega una URL. Si la dejas vacía usamos la imagen predeterminada.'}
              </span>
              {photoFieldError && (
                <span id="space-image-error" className="field-error" role="alert">
                  {photoFieldError}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <fieldset className="court-week" disabled={!canSchedule}>
        <legend>Grilla semanal{canSchedule ? '' : ' (solo lectura)'}</legend>
        <p className="field-hint">
          {canSchedule
            ? 'Activa los días y define apertura y cierre. Se guarda la primera franja de cada día; las excepciones por fecha se administran aparte.'
            : 'Necesitas schedule:manage para editar la grilla. Puedes guardar el resto de la cancha sin tocarla.'}
        </p>
        {errors.week && (
          <span className="field-error" role="alert">
            {errors.week}
          </span>
        )}
        <ul className="court-week-list">
          {week.map((day) => {
            const name = WEEKDAY_NAMES[day.dayOfWeek];
            const dayError = errors[`day-${day.dayOfWeek}`];
            return (
              <li key={day.dayOfWeek} className="court-week-row">
                <label className="court-week-day">
                  <input
                    type="checkbox"
                    checked={day.enabled}
                    disabled={!canSchedule}
                    aria-label={`Abrir ${name}`}
                    onChange={(event) =>
                      updateDay(day.dayOfWeek, { enabled: event.target.checked })
                    }
                  />
                  <span>{name}</span>
                </label>
                <label className="court-week-time">
                  <span>Apertura</span>
                  <input
                    type="time"
                    step={900}
                    value={day.opensAt}
                    aria-label={`Apertura ${name}`}
                    disabled={!canSchedule || !day.enabled}
                    onChange={(event) =>
                      updateDay(day.dayOfWeek, { opensAt: event.target.value })
                    }
                  />
                </label>
                <label className="court-week-time">
                  <span>Cierre</span>
                  <input
                    type="time"
                    step={900}
                    value={day.closesAt}
                    aria-label={`Cierre ${name}`}
                    disabled={!canSchedule || !day.enabled}
                    onChange={(event) =>
                      updateDay(day.dayOfWeek, { closesAt: event.target.value })
                    }
                  />
                </label>
                {dayError && (
                  <span className="field-error" role="alert">
                    {dayError}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="button-row">
        <button
          className="button button-primary"
          type="submit"
          disabled={mutation.isPending}
        >
          {mutation.isPending
            ? 'Guardando…'
            : space
              ? 'Guardar cambios'
              : 'Crear cancha'}
        </button>
        <button
          className="button button-ghost"
          type="button"
          onClick={onClose}
          disabled={mutation.isPending}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
