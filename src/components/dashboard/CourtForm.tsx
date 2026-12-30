import { minorToMajor, currencyExponent, amountInputToMinor } from '../../lib/money';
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
import { PlanLimitNotice } from '../PlanLimitNotice';
import { planLimitProblem } from '../../lib/planLimit';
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

function initialValues(space: SpaceSummary | null, currency: string): SpaceFormValues {
  return {
    name: space?.name ?? '',
    sport: space?.sport ?? '',
    slotMinutes: String(space?.slotMinutes ?? 60),
    bufferMinutes: String(space?.bufferMinutes ?? 0),
    basePrice:
      space?.basePriceMinor !== null && space?.basePriceMinor !== undefined
        ? minorToMajor(space.basePriceMinor, currency).toFixed(currencyExponent(currency))
        : '',
    status: space?.status ?? 'active',
    imageUrl: space?.presentationImageUrl ?? '',
  };
}

/**
 * COP uses whole pesos in both the form and the API. Other currencies
 * use their declared scale when converting form amounts.
 */

function buildSpaceInput(
  values: SpaceFormValues,
  currency: string,
): {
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
    const parsed = amountInputToMinor(rawPrice, currency);
    if (parsed === null) {
      const scale = currencyExponent(currency);
      errors.basePrice =
        currency === 'COP'
          ? 'Ingresa un monto mayor que cero, en pesos enteros.'
          : scale === 0
            ? 'Ingresa un monto mayor que cero, en unidades enteras.'
            : `Ingresa un monto mayor que cero, con máximo ${scale} decimales.`;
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

/** Marca del montaje del formulario: cerrarlo mata lo que quedó en vuelo. */
interface FormInstance {
  alive: boolean;
}

/**
 * Clave del intento de alta: la sesión que lo envió y la sede donde se creó.
 * La cancha creada por un intento solo se reutiliza en ese mismo intento, así
 * que un alta de otra sede o de otra cuenta no la adopta.
 */
function attemptKey(input: { startedBy: SessionScope; establishmentId: string }): string {
  return `${input.startedBy}::${input.establishmentId}`;
}

/**
 * `true` si la respuesta todavía puede cerrar el formulario que la envió: el
 * montaje sigue abierto, la pantalla no cambió de sede y la sesión es la misma.
 * Un alta que llegó a la API bajo otra cuenta, otra sede o después de cerrar el
 * formulario no se anuncia como guardada en esta vista.
 */
function ownsForm(
  input: { startedBy: SessionScope; establishmentId: string },
  instance: FormInstance,
  currentEstablishmentId: string,
): boolean {
  return (
    instance.alive &&
    currentEstablishmentId === input.establishmentId &&
    sameSession(input.startedBy)
  );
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

  const [values, setValues] = useState<SpaceFormValues>(() => initialValues(space, currency));
  const [week, setWeek] = useState<CourtDayDraft[]>(() =>
    space ? weekFromHours(space.operatingHours) : defaultCourtWeek(),
  );
  const [errors, setErrors] = useState<SpaceFormErrors>({});
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  // El error del archivo es independiente del campo URL: sobrevive al envío
  // para que el dueño vea por qué su imagen no se subió.
  const [photoError, setPhotoError] = useState<string | null>(null);
  /**
   * Canchas creadas por intento (sesión + sede). Se guarda la del envío aunque
   * la respuesta ya haya llegado cuando la vista muestra otra sede: su
   * reintento no repite el POST y refresca el listado de origen. Un alta de
   * otra sede o de otra sesión no la adopta porque su clave no coincide.
   */
  const createdByAttemptRef = useRef(new Map<string, SpaceSummary>());
  /**
   * `true` cuando este envío ya confirmó al menos una escritura. Si un paso
   * posterior falla (la foto), la API ya cambió aunque el formulario muestre el
   * error: el listado de origen se invalida para que la cancha aparezca.
   */
  const wroteRef = useRef(false);
  /**
   * Montaje actual del formulario. Cerrarlo deja la marca en `false`: la
   * respuesta de un envío viejo no cierra ni selecciona nada en el formulario
   * que ahora está abierto, aunque sea el mismo componente remontado.
   */
  const instanceRef = useRef<FormInstance>({ alive: false });
  useEffect(() => {
    // StrictMode monta, limpia y vuelve a montar: el setup re-marca el
    // formulario como vivo, si no la limpieza simulada del primer montaje
    // dejaría esta instancia cerrada para siempre y su respuesta no podría
    // cerrar el formulario que la persona sí tiene en pantalla.
    instanceRef.current.alive = true;
    return () => {
      instanceRef.current.alive = false;
    };
  }, []);
  /**
   * Sede del último render. La cancha creada por un envío de la sede A no se
   * adopta como propia en el formulario de la sede B: un envío nuevo crearía la
   * suya en vez de PATCHea la de A bajo otra sede.
   */
  const venueRef = useRef(establishmentId);
  venueRef.current = establishmentId;

  const mutation = useMutation({
    mutationFn: async (input: {
      values: SpaceFormValues;
      hours: CourtDayDraft[];
      imageUrl: string;
      file: File | null;
      /** Sede a la que pertenece el envío: su listado es el que se invalida. */
      establishmentId: string;
      /** Moneda con la que se construyó la tarifa: el reintento conserva su escala. */
      currency: string;
      /** Sesión que envió el formulario: cada paso posterior se ata a ella. */
      startedBy: SessionScope;
    }) => {
      const { startedBy } = input;
      // La sede y la moneda del envío viajan en las variables: el reintento
      // escribe en la misma sede y con la misma escala aunque la pantalla ya
      // muestre otra sede o su moneda haya cambiado.
      const venueId = input.establishmentId;
      // Cada paso del alta (POST, foto firmada, PATCH y grilla) se comprueba
      // contra la sesión que envió el formulario: un 401 tardío no encadena el
      // siguiente paso bajo otra cuenta.
      assertSessionScope(startedBy);
      const built = buildSpaceInput(input.values, input.currency);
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

      const attempt = attemptKey(input);
      let saved: SpaceSummary | null =
        space ?? createdByAttemptRef.current.get(attempt) ?? null;
      if (!saved) {
        const created = await createSpace(venueId, built.input);
        // Un alta que vuelve con otra sesión no se adopta como propia: no se
        // guarda como cancha del intento ni se PATCHea en el reintento.
        assertSessionScope(startedBy);
        saved = created;
        wroteRef.current = true;
        // Se guarda por intento (sesión + sede) aunque la pantalla ya muestre
        // otra sede: el reintento de este envío reusa la cancha en la sede que
        // la creó en vez de hacer un segundo POST, y ningún otro alta la
        // adopta porque su clave no coincide.
        createdByAttemptRef.current.set(attempt, created);
      } else {
        // Reintento de un alta parcial: la cancha ya existe, así que las
        // correcciones del formulario se guardan con un PATCH de la misma sede.
        assertSessionScope(startedBy);
        saved = await updateSpace(venueId, saved.id, built.input);
        assertSessionScope(startedBy);
        wroteRef.current = true;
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
          venueId,
          saved.id,
          input.file,
        );
        assertSessionScope(startedBy);
        saved = await updateSpace(venueId, saved.id, {
          presentationImageUrl: publicUrl,
        });
        wroteRef.current = true;
      } else if (image.choice.kind === 'custom') {
        if (saved.presentationImageUrl !== image.choice.url) {
          assertSessionScope(startedBy);
          saved = await updateSpace(venueId, saved.id, {
            presentationImageUrl: image.choice.url,
          });
          wroteRef.current = true;
        }
      } else if (space?.presentationImageUrl) {
        assertSessionScope(startedBy);
        saved = await updateSpace(venueId, saved.id, {
          presentationImageUrl: null,
        });
        wroteRef.current = true;
      }

      if (canSchedule && grid?.changed && grid.hours.length > 0) {
        assertSessionScope(startedBy);
        await replaceOperatingHours(venueId, saved.id, grid.hours);
        wroteRef.current = true;
      }

      // Último paso tardío: la grilla ya viajó, pero un cambio de sesión aquí
      // todavía impide cerrar el formulario como guardado.
      assertSessionScope(startedBy);
      return saved;
    },
    onMutate: () => {
      // Cada envío (y cada reintento) empieza sin escrituras confirmadas.
      wroteRef.current = false;
    },
    onSuccess: async (saved, input) => {
      // La cancha quedó en la API, pero este formulario ya no pertenece a la
      // sesión que la guardó: no se invalida la lista ni se cierra como
      // guardada.
      if (!sameSession(input.startedBy)) return;
      // El listado que hay que refrescar es el de la sede del envío, aunque el
      // dueño ya esté mirando otra o haya cerrado el formulario: la API ya
      // cambió esa sede y su listado sigue en caché.
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.spaces(input.establishmentId),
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
          input.establishmentId,
          saved.id,
        ),
      });
      if (!sameSession(input.startedBy)) return;
      // Último paso tardío: la caché ya quedó invalidada, pero cerrar el
      // formulario como guardado es del envío original —de esta instancia y de
      // esta sede—, no de la pantalla que esté abierta ahora.
      if (!ownsForm(input, instanceRef.current, venueRef.current)) return;
      onSaved(saved);
    },
    onError: (_error, input) => {
      // El alta llegó a la API y falló un paso posterior (la foto): la cancha
      // ya existe y su listado no puede seguir mostrando el estado anterior.
      // Se invalida el listado de origen sin tocar el error del formulario, así
      // que el reintento sigue disponible y reusa la cancha creada (PATCH, no
      // otro POST).
      if (!wroteRef.current) return;
      if (!sameSession(input.startedBy)) return;
      // La cancha del intento se busca por sesión + sede: el alta parcial
      // puede haber ocurrido en la sede A aunque la vista ya muestre B.
      const persisted =
        createdByAttemptRef.current.get(attemptKey(input)) ?? space;
      if (!persisted) return;
      void queryClient.invalidateQueries({
        queryKey: establishmentKeys.spaces(input.establishmentId),
      });
      // El PATCH pudo cambiar tarifa o franja antes de fallar: la
      // disponibilidad cacheada de esa cancha tampoco vale.
      void queryClient.invalidateQueries({
        queryKey: establishmentKeys.availabilityForSpace(
          input.establishmentId,
          persisted.id,
        ),
      });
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
      current.map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day)),
    );
    setErrors((current) => ({ ...current, [`day-${dayOfWeek}`]: undefined, week: undefined }));
    if (mutation.isError) mutation.reset();
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canWrite) return;
    const result = buildSpaceInput(values, currency);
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
    // conserva la sesión y la sede del envío original.
    mutation.mutate({
      values,
      hours: week,
      imageUrl: values.imageUrl,
      file: photoFile,
      establishmentId,
      currency,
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
          Tu membresía no tiene permiso para {space ? 'editar' : 'crear'} canchas en esta sede. Pide
          a un dueño que revise tu acceso.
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

      {planLimitProblem(mutation.error) ? (
        <PlanLimitNotice error={mutation.error} to="/panel/planes" />
      ) : (
        <Alert error={mutation.error} />
      )}
      {mutation.isError && !planLimitProblem(mutation.error) && (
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
          inputMode={currency === 'COP' ? 'numeric' : 'decimal'}
          value={values.basePrice}
          onChange={(event) => update('basePrice', event.target.value)}
          error={fieldError('basePrice')}
          hint={
            space
              ? 'Déjala vacía para conservar la tarifa actual.'
              : currency === 'COP'
                ? 'Opcional. Ingresa el valor en pesos enteros.'
                : 'Opcional. Ingresa el valor en la moneda indicada.'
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
