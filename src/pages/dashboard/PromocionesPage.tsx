import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useDraftState } from '../../dashboard/useDraftState';
import { shouldRetry } from '../../api/client';
import {
  createPromotion,
  discountKeys,
  listDiscountCodes,
  listPromotions,
  promotionFormErrors,
  updatePromotion,
  type Promotion,
} from '../../api/discounts';
import {
  establishmentKeys,
  fetchSpaces,
  type SpaceSummary,
} from '../../api/establishments';
import { usePermissions } from '../../auth/usePermissions';
import { Alert } from '../../components/Alert';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { ContentDialog } from '../../components/dashboard/content/ContentDialog';
import {
  CalendarGlyph,
  CloseGlyph,
  EyeGlyph,
  PencilGlyph,
  PowerGlyph,
  TagGlyph,
} from '../../components/dashboard/content/ContentIcons';
import {
  ContentField,
  ContentFilters,
  StatusPill,
  type ContentFilterCounts,
} from '../../components/dashboard/content/ContentUi';
import {
  assignableCodes,
  emptyPromotionDraft,
  formatDayKey,
  promotionCreateInput,
  promotionDraftFrom,
  promotionFilterGroup,
  promotionState,
  promotionUpdateInput,
  promoteStateLabel,
  validatePromotionDraft,
  type PromotionDraft,
  type PromotionFieldErrors,
  type PromotionStateName,
} from '../../dashboard/promotions';
import { useVenueContext } from '../../dashboard/useVenueContext';
import { dayEndIso, dateInTimeZone } from '../../dashboard/venueTime';
import type { ContentFilter } from '../../mocks/ownerContent';

const NAME_LIMIT = 80;
const DESCRIPTION_LIMIT = 300;
const FALLBACK_TIME_ZONE = 'America/Bogota';

const STATE_TONE: Record<PromotionStateName, 'ok' | 'off' | 'warn' | 'expired'> = {
  active: 'ok',
  scheduled: 'warn',
  expired: 'expired',
  inactive: 'off',
};

function emptyDraft(today: string): PromotionDraft {
  return emptyPromotionDraft(today);
}

/**
 * Promociones de la sede contra `src/modules/discounts` de la API.
 *
 * El código de descuento es opcional: la promoción se guarda igual y se puede
 * asociar o desasociar después. La lista de códigos se lee del mismo contrato
 * para ofrecer solo los que no están tomados por otra promoción.
 */
export function PromocionesPage() {
  const data = useVenueContext();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { requirePermission } = usePermissions(data.establishmentId ?? undefined);

  const timeZone = data.timeZone ?? FALLBACK_TIME_ZONE;
  const today = data.today ?? dateInTimeZone(timeZone);
  // Hasta que la ficha de la sede diga su zona real, `timeZone` es un relleno:
  // guardar con él desplazaría la vigencia (un día entero en algunos casos), así
  // que el formulario no guarda mientras la zona sea provisional.
  const zoneReady = Boolean(data.timeZone);
  const establishmentId = data.establishmentId;
  const canRead = requirePermission('price:read');
  const canManage = requirePermission('price:manage');

  const promotionsQuery = useQuery({
    queryKey: discountKeys.promotions(establishmentId ?? 'none'),
    queryFn: () => listPromotions(establishmentId!),
    enabled: Boolean(establishmentId) && canRead,
    retry: shouldRetry,
  });

  const codesQuery = useQuery({
    queryKey: discountKeys.codes(establishmentId ?? 'none'),
    queryFn: () => listDiscountCodes(establishmentId!),
    enabled: Boolean(establishmentId) && canRead,
    retry: shouldRetry,
  });

  const spacesQuery = useQuery({
    queryKey: establishmentKeys.spaces(establishmentId ?? 'none'),
    queryFn: () => fetchSpaces(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const promotions = promotionsQuery.data ?? [];
  const codes = codesQuery.data ?? [];
  const spaces: SpaceSummary[] = spacesQuery.data ?? [];

  const [draft, setDraft, revision] = useDraftState<PromotionDraft>(() => emptyDraft(today));
  const [errors, setErrors] = useState<PromotionFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** Edición pedida antes de conocer la zona real de la sede. */
  const [pendingEditId, setPendingEditId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ContentFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [validity, setValidity] = useState('');
  const [validityError, setValidityError] = useState<string | null>(null);
  /** Si el dueño ya escribió la vigencia del detalle, su valor manda. */
  const validityTouched = useRef(false);

  const selected = promotions.find((item) => item.id === selectedId) ?? null;

  const states = useMemo(
    () =>
      new Map(
        promotions.map((promotion) => [
          promotion.id,
          promotionState(promotion, today, timeZone),
        ]),
      ),
    [promotions, today, timeZone],
  );

  const counts = useMemo<ContentFilterCounts>(() => {
    let active = 0;
    for (const state of states.values()) {
      if (promotionFilterGroup(state) === 'active') active += 1;
    }
    return {
      all: promotions.length,
      active,
      inactive: promotions.length - active,
    };
  }, [promotions.length, states]);

  const visible = promotions.filter((promotion) => {
    if (filter === 'all') return true;
    const state = states.get(promotion.id) ?? 'inactive';
    return promotionFilterGroup(state) === filter;
  });

  const selectableCodes = useMemo(
    () => assignableCodes(codes, promotions, editingId),
    [codes, promotions, editingId],
  );

  /**
   * Sede del último render. Las respuestas tardías se comparan contra ella:
   * una mutación lanzada en la sede A no debe escribir en el borrador, el
   * detalle ni los errores de la sede B.
   */
  const venueRef = useRef<string | null>(establishmentId);
  venueRef.current = establishmentId;

  /**
   * Invalida siempre la sede donde se lanzó la mutación, aunque el dueño ya
   * haya cambiado a otra: el listado de A sigue cacheado y la API ya cambió.
   */
  const invalidate = async (venueId: string | null | undefined) => {
    if (!venueId) return;
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: discountKeys.promotions(venueId),
      }),
      // Asociar o desasociar un código cambia el listado de códigos.
      queryClient.invalidateQueries({
        queryKey: discountKeys.codes(venueId),
      }),
    ]);
  };

  const ZONE_PENDING_MESSAGE =
    'Esperando la zona horaria de la sede. Vuelve a intentarlo en un momento.';

  /** La sede y el modo de la edición se fijan al enviar, no al responder. */
  type SaveContext = {
    venueId: string | null;
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!establishmentId) throw new Error('No hay una sede activa.');
      if (!zoneReady) {
        setFormError(ZONE_PENDING_MESSAGE);
        throw Object.assign(new Error('zona-provisional'), { handled: true });
      }
      const current = editingId
        ? promotions.find((item) => item.id === editingId)
        : null;
      if (editingId && !current) {
        throw new Error('La promoción ya no está en el listado.');
      }
      const nextErrors = validatePromotionDraft(draft, today, {
        previous: current
          ? promotionDraftFrom(current, timeZone)
          : undefined,
      });
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        throw Object.assign(new Error('datos-invalidos'), {
          handled: true,
        });
      }
      if (current) {
        const patch = promotionUpdateInput(current, draft, timeZone);
        if (Object.keys(patch).length === 0) return current;
        return updatePromotion(establishmentId, current.id, patch);
      }
      return createPromotion(establishmentId, promotionCreateInput(draft, timeZone));
    },
    onMutate: () => ({
      venueId: establishmentId,
      revision: revision.current,
      editing: Boolean(editingId),
    }),
    onSuccess: async (saved, _variables, context) => {
      const venueId = context?.venueId ?? null;
      await invalidate(venueId);
      toast.success({
        title: context?.editing ? 'Promoción actualizada' : 'Promoción publicada',
        message: `${saved.name} quedó ${
          saved.active ? 'activa' : 'inactiva'
        } para la sede.`,
      });
      // Lo que el dueño escribió en otra sede mientras tanto es suyo.
      if (venueId !== venueRef.current || context?.revision !== revision.current) return;
      setEditingId(null);
      setDraft(emptyDraft(today));
      setErrors({});
      setFormError(null);
    },
    onError: (error: unknown, _variables, context) => {
      if (
        error &&
        typeof error === 'object' &&
        (error as { handled?: boolean }).handled
      ) {
        return;
      }
      if (context?.venueId !== venueRef.current) return;
      const mapped = promotionFormErrors(error);
      if (context?.revision !== revision.current) {
        toast.error({
          title: 'No se guardó la promoción enviada',
          message: mapped.formError ?? 'Revisa los datos antes de volver a enviar.',
        });
        return;
      }
      setErrors(mapped.fields);
      // El formulario conserva lo escrito para que el dueño corrija o reintente.
      setFormError(mapped.formError);
    },
  });

  const toggle = useMutation({
    mutationFn: (promotion: Promotion) =>
      updatePromotion(establishmentId!, promotion.id, {
        active: !promotion.active,
      }),
    onMutate: (): SaveContext => ({
      venueId: establishmentId,
    }),
    onSuccess: async (saved, _promotion, context) => {
      await invalidate(context?.venueId ?? null);
      toast.success({
        title: saved.active ? 'Promoción reactivada' : 'Promoción desactivada',
        message: saved.name,
      });
    },
    onError: (error: unknown, _promotion, context) => {
      if ((context?.venueId ?? null) !== venueRef.current) return;
      setFormError(promotionFormErrors(error).formError);
    },
  });

  const saveValidity = useMutation({
    mutationFn: (value: string) => {
      if (!selected) throw new Error('No hay una promoción seleccionada.');
      if (!zoneReady) {
        setValidityError(ZONE_PENDING_MESSAGE);
        throw Object.assign(new Error('zona-provisional'), { handled: true });
      }
      return updatePromotion(establishmentId!, selected.id, {
        endsAt: dayEndIso(value, timeZone),
      });
    },
    onMutate: (): SaveContext & { timeZone: string } => ({
      venueId: establishmentId,
      timeZone,
    }),
    onSuccess: async (saved, _value, context) => {
      await invalidate(context?.venueId ?? null);
      toast.success({
        title: 'Vigencia actualizada',
        message: `Ahora termina el ${formatDayKey(
          promotionDraftFrom(saved, context?.timeZone ?? timeZone).endsAt,
        )}.`,
      });
    },
    onError: (error: unknown, _value, context) => {
      if (
        error &&
        typeof error === 'object' &&
        (error as { handled?: boolean }).handled
      ) {
        return;
      }
      // El aviso es del detalle de la sede que guardó, no del que se ve ahora.
      if ((context?.venueId ?? null) !== venueRef.current) return;
      const mapped = promotionFormErrors(error);
      setValidityError(mapped.formError ?? mapped.fields.endsAt ?? null);
    },
  });

  /**
   * El borrador pertenece a la sede donde se escribió. Al cambiar de sede se
   * descartan borrador, edición y vigencia en curso: guardar desde la sede
   * nueva no debe reutilizar lo que se estaba escribiendo en la anterior.
   */
  const lastVenueRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (lastVenueRef.current === undefined) {
      lastVenueRef.current = establishmentId;
      return;
    }
    if (lastVenueRef.current === establishmentId) return;
    lastVenueRef.current = establishmentId;
    setDraft(emptyDraft(today));
    setErrors({});
    setFormError(null);
    setEditingId(null);
    setPendingEditId(null);
    setSelectedId(null);
    setValidity('');
    setValidityError(null);
    save.reset();
  }, [establishmentId, today, save]);

  /**
   * La vigencia se valida antes de llamar a la API: el aviso aparece en el
   * mismo gesto y no se gasta una petición en una fecha imposible.
   */
  const handleSaveValidity = () => {
    if (!selected) return;
    const startKey = selected.startsAt
      ? promotionDraftFrom(selected, timeZone).startsAt
      : '';
    if (!validity) {
      setValidityError('Selecciona una fecha de fin.');
      return;
    }
    if (startKey && validity < startKey) {
      setValidityError('La fecha de fin no puede ser anterior al inicio.');
      return;
    }
    if (validity < today) {
      setValidityError('La promoción quedaría vencida.');
      return;
    }
    saveValidity.mutate(validity);
  };

  const set = <K extends keyof PromotionDraft>(key: K, value: PromotionDraft[K]) => {
    // Escribir a mano cancela la edición diferida: cuando llegue la zona no
    // puede pisar el borrador que la persona está redactando.
    setPendingEditId(null);
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(null);
  };

  /**
   * Precarga la promoción con la zona real de la sede. Los días de vigencia se
   * leen del instante, así que precargar con una zona provisional (la de
   * relleno o la del navegador) mostraría un día distinto del que la API tiene
   * y el PATCH movería la promoción sin que el dueño lo pida.
   */
  const applyEdit = useCallback(
    (promotion: Promotion) => {
      setEditingId(promotion.id);
      setDraft(promotionDraftFrom(promotion, timeZone));
      setErrors({});
      setFormError(null);
      save.reset();
      const form = document.getElementById('promo-form');
      // jsdom no implementa scrollIntoView; en el navegador lleva al formulario.
      if (form && typeof form.scrollIntoView === 'function') {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [timeZone, save],
  );

  const startEdit = (promotion: Promotion) => {
    if (!zoneReady) {
      // Sin la zona real el borrador sería de otra zona: se abre en cuanto
      // llegue, en vez de mostrar fechas que no son las de la sede.
      setPendingEditId(promotion.id);
      setFormError(null);
      return;
    }
    applyEdit(promotion);
  };

  /** La zona llegó (o se reintentó con éxito): se abre la edición pendiente. */
  useEffect(() => {
    if (!pendingEditId || !zoneReady) return;
    const promotion = promotions.find((item) => item.id === pendingEditId);
    setPendingEditId(null);
    if (promotion) applyEdit(promotion);
  }, [pendingEditId, zoneReady, promotions, applyEdit]);

  /** Reintento de la ficha de la sede: sin su zona no se puede editar. */
  const retryZone = () => {
    if (!establishmentId) return;
    void queryClient.invalidateQueries({
      queryKey: establishmentKeys.detail(establishmentId),
    });
  };

  const reset = () => {
    setEditingId(null);
    setPendingEditId(null);
    setDraft(emptyDraft(today));
    setErrors({});
    setFormError(null);
    save.reset();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    setFormError(null);
    if (!zoneReady) {
      setFormError(ZONE_PENDING_MESSAGE);
      return;
    }
    save.mutate();
  };

  const openDetail = (promotion: Promotion) => {
    setSelectedId(promotion.id);
    setValidityError(null);
    validityTouched.current = false;
    setValidity(promotionDraftFrom(promotion, timeZone).endsAt);
  };

  /**
   * La vigencia del detalle también se lee del instante: si el detalle se abrió
   * antes de conocer la zona, se corrige cuando llega (salvo que el dueño ya la
   * haya escrito), en vez de guardar el día de otra zona.
   */
  useEffect(() => {
    if (!selected || !zoneReady || validityTouched.current) return;
    setValidity(promotionDraftFrom(selected, timeZone).endsAt);
  }, [selected, zoneReady, timeZone]);

  const pending = save.isPending || toggle.isPending || saveValidity.isPending;

  return (
    <section className="dash-page content-page">
      <header className="dash-page-head content-page-head">
        <div>
          <h2>Promociones</h2>
          <p>
            Crea y administra las promociones de la sede. El código de descuento
            es opcional y lo valida el servidor al reservar.
          </p>
        </div>
        <VenueSwitch />
      </header>

      {data.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}
      {!data.pendingEstablishments && !establishmentId ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {/* La vigencia se guarda en la zona de la sede: sin ella no se edita ni se
          guarda, y si la ficha falló se puede reintentar la lectura. */}
      {establishmentId && !zoneReady ? (
        data.detailError ? (
          <div className="content-list-head">
            <Alert
              error="No se pudo leer la zona horaria de la sede: sin ella la vigencia se guardaría en otra zona."
            />
            <button type="button" className="button button-ghost" onClick={retryZone}>
              Reintentar
            </button>
          </div>
        ) : (
          <p className="dash-empty" role="status">
            Cargando la zona horaria de la sede…
          </p>
        )
      ) : null}

      {establishmentId && !canRead ? (
        <p className="dash-empty">
          Tu membresía no puede consultar las promociones de esta sede.
        </p>
      ) : null}

      {establishmentId && canRead ? (
        <div className="content-grid">
          {canManage ? (
            <section
              className="dash-card content-card"
              aria-labelledby="promo-form-title"
              id="promo-form"
            >
              <h3 id="promo-form-title" className="content-card-title">
                <TagGlyph /> {editingId ? 'Editar promoción' : 'Crear promoción'}
              </h3>

              {pendingEditId ? (
                <p className="content-empty" role="status">
                  Esperando la zona horaria de la sede para precargar la vigencia…
                </p>
              ) : null}

              {formError ? <Alert error={formError} /> : null}

              <form className="content-form" onSubmit={submit} noValidate>
                <ContentField
                  id="promo-name"
                  label="Nombre"
                  required
                  error={errors.name}
                  counter={`${draft.name.length}/${NAME_LIMIT}`}
                >
                  <input
                    id="promo-name"
                    value={draft.name}
                    maxLength={NAME_LIMIT}
                    aria-invalid={Boolean(errors.name) || undefined}
                    aria-describedby={errors.name ? 'promo-name-error' : undefined}
                    onChange={(event) => set('name', event.target.value)}
                  />
                </ContentField>

                <ContentField
                  id="promo-description"
                  label="Descripción"
                  error={errors.description}
                  counter={`${draft.description.length}/${DESCRIPTION_LIMIT}`}
                >
                  <textarea
                    id="promo-description"
                    rows={4}
                    maxLength={DESCRIPTION_LIMIT}
                    value={draft.description}
                    aria-invalid={Boolean(errors.description) || undefined}
                    aria-describedby={
                      errors.description ? 'promo-description-error' : undefined
                    }
                    onChange={(event) => set('description', event.target.value)}
                  />
                </ContentField>

                <ContentField id="promo-space" label="Cancha (opcional)" error={errors.spaceId}>
                  <select
                    id="promo-space"
                    value={draft.spaceId}
                    aria-invalid={Boolean(errors.spaceId) || undefined}
                    aria-describedby={
                      errors.spaceId ? 'promo-space-error' : undefined
                    }
                    onChange={(event) => set('spaceId', event.target.value)}
                  >
                    <option value="">Toda la sede</option>
                    {spaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name}
                      </option>
                    ))}
                  </select>
                </ContentField>

                <div className="content-field-row">
                  <ContentField
                    id="promo-start"
                    label="Fecha de inicio"
                    required
                    error={errors.startsAt}
                  >
                    <input
                      id="promo-start"
                      type="date"
                      value={draft.startsAt}
                      aria-invalid={Boolean(errors.startsAt) || undefined}
                      aria-describedby={
                        errors.startsAt ? 'promo-start-error' : undefined
                      }
                      onChange={(event) => set('startsAt', event.target.value)}
                    />
                  </ContentField>

                  <ContentField
                    id="promo-end"
                    label="Fecha de fin"
                    required
                    error={errors.endsAt}
                  >
                    <input
                      id="promo-end"
                      type="date"
                      value={draft.endsAt}
                      min={draft.startsAt || today}
                      aria-invalid={Boolean(errors.endsAt) || undefined}
                      aria-describedby={errors.endsAt ? 'promo-end-error' : undefined}
                      onChange={(event) => set('endsAt', event.target.value)}
                    />
                  </ContentField>
                </div>

                <ContentField
                  id="promo-code"
                  label="Código de descuento (opcional)"
                  error={errors.codeId}
                >
                  <select
                    id="promo-code"
                    value={draft.codeId}
                    aria-invalid={Boolean(errors.codeId) || undefined}
                    aria-describedby={errors.codeId ? 'promo-code-error' : undefined}
                    onChange={(event) => set('codeId', event.target.value)}
                  >
                    <option value="">Sin código</option>
                    {selectableCodes.map((code) => (
                      <option key={code.id} value={code.id}>
                        {code.code} · {code.percentage}%
                      </option>
                    ))}
                  </select>
                  <span className="field-hint">
                    {selectableCodes.length === 0
                      ? 'No hay códigos libres en esta sede: puedes guardar la promoción sin código.'
                      : 'Puedes guardar sin código y asociarlo después desde Códigos.'}
                  </span>
                </ContentField>

                <div className="content-actions">
                  <button type="button" className="button button-ghost" onClick={reset}>
                    Limpiar
                  </button>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={save.isPending || !zoneReady}
                  >
                    {save.isPending
                      ? 'Guardando…'
                      : editingId
                        ? 'Guardar cambios'
                        : 'Publicar promoción'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          <section className="dash-card content-card" aria-labelledby="promo-list-title">
            <div className="content-list-head">
              <h3 id="promo-list-title" className="content-card-title">
                <TagGlyph /> Listado de promociones
              </h3>
              <ContentFilters value={filter} onChange={setFilter} counts={counts} />
            </div>

            {promotionsQuery.isPending ? (
              <p className="content-empty">Cargando promociones…</p>
            ) : promotionsQuery.isError ? (
              <>
                <p className="content-empty">
                  {promotionFormErrors(promotionsQuery.error).formError}
                </p>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => void promotionsQuery.refetch()}
                >
                  Reintentar
                </button>
              </>
            ) : visible.length === 0 ? (
              <p className="content-empty">No hay promociones en este filtro.</p>
            ) : (
              <div className="content-table-wrap">
                <table className="content-table">
                  <thead>
                    <tr>
                      <th scope="col">Nombre</th>
                      <th scope="col">Cancha</th>
                      <th scope="col">Código</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Vigencia</th>
                      <th scope="col">
                        <span className="content-visually-hidden">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((promotion) => {
                      const state = states.get(promotion.id) ?? 'inactive';
                      const draftOf = promotionDraftFrom(promotion, timeZone);
                      return (
                        <tr key={promotion.id}>
                          <td>
                            <strong className="content-row-title">{promotion.name}</strong>
                          </td>
                          <td>{promotion.space?.name ?? 'Toda la sede'}</td>
                          <td>{promotion.discountCode?.code ?? 'Sin código'}</td>
                          <td>
                            <StatusPill tone={STATE_TONE[state]}>
                              {promoteStateLabel(state)}
                            </StatusPill>
                          </td>
                          <td className="content-date-range">
                            {draftOf.startsAt ? formatDayKey(draftOf.startsAt) : 'Sin inicio'} -{' '}
                            {draftOf.endsAt ? formatDayKey(draftOf.endsAt) : 'Sin fin'}
                          </td>
                          <td>
                            <div className="content-row-actions">
                              <button
                                type="button"
                                className="content-icon-btn"
                                aria-label={`Ver ${promotion.name}`}
                                title="Ver detalle"
                                onClick={() => openDetail(promotion)}
                              >
                                <EyeGlyph />
                              </button>
                              {canManage ? (
                                <>
                                  <button
                                    type="button"
                                    className="content-icon-btn"
                                    aria-label={`Editar ${promotion.name}`}
                                    title="Editar"
                                    onClick={() => startEdit(promotion)}
                                  >
                                    <PencilGlyph />
                                  </button>
                                  <button
                                    type="button"
                                    className="content-icon-btn"
                                    aria-label={
                                      promotion.active
                                        ? `Desactivar ${promotion.name}`
                                        : `Reactivar ${promotion.name}`
                                    }
                                    title={promotion.active ? 'Desactivar' : 'Reactivar'}
                                    onClick={() => toggle.mutate(promotion)}
                                  >
                                    <PowerGlyph />
                                  </button>
                                </>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      <ContentDialog
        open={Boolean(selected)}
        labelledBy="promo-detail-title"
        onClose={() => setSelectedId(null)}
      >
        {selected ? (
          <div className="content-detail">
            <header className="content-detail-head">
              <h2 id="promo-detail-title">Detalle de promoción</h2>
              <button
                type="button"
                className="content-icon-btn"
                aria-label="Cerrar detalle"
                onClick={() => setSelectedId(null)}
              >
                <CloseGlyph />
              </button>
            </header>

            <div className="content-detail-body">
              <div className="content-detail-main">
                <div>
                  <h3>{selected.name}</h3>
                  <div className="content-detail-chips">
                    <StatusPill
                      tone={STATE_TONE[states.get(selected.id) ?? 'inactive']}
                    >
                      {promoteStateLabel(states.get(selected.id) ?? 'inactive')}
                    </StatusPill>
                  </div>
                  <p className="content-detail-meta">
                    <CalendarGlyph size={16} /> Vigencia:{' '}
                    {formatDayKey(promotionDraftFrom(selected, timeZone).startsAt)} -{' '}
                    {formatDayKey(promotionDraftFrom(selected, timeZone).endsAt)}
                  </p>
                  <p className="content-detail-meta">
                    <TagGlyph size={16} /> Cancha:{' '}
                    {selected.space?.name ?? 'Toda la sede'}
                  </p>
                  <p className="content-detail-meta">
                    <TagGlyph size={16} /> Código:{' '}
                    {selected.discountCode
                      ? `${selected.discountCode.code} (${selected.discountCode.percentage}%)`
                      : 'Sin código'}
                  </p>
                  <div className="content-detail-copy">
                    <strong>Descripción</strong>
                    <p>{selected.description || 'Sin descripción.'}</p>
                  </div>
                  <p className="content-detail-note">
                    {selected.discountCode
                      ? 'El código se canjea una sola vez al crear la reserva.'
                      : 'La promoción no tiene código: puedes asociar uno cuando quieras.'}{' '}
                    <Link to="/panel/codigos">Administrar códigos</Link>
                  </p>
                </div>
              </div>

              {canManage ? (
                <aside
                  className="content-detail-side"
                  aria-label="Acciones de la promoción"
                >
                  <div className="content-field">
                    <div className="content-field-head">
                      <label htmlFor="promo-validity">Actualizar vigencia</label>
                    </div>
                    <input
                      id="promo-validity"
                      type="date"
                      min={
                        promotionDraftFrom(selected, timeZone).startsAt || today
                      }
                      value={validity}
                      aria-invalid={Boolean(validityError) || undefined}
                      aria-describedby={
                        validityError ? 'promo-validity-error' : undefined
                      }
                      onChange={(event) => {
                        validityTouched.current = true;
                        setValidity(event.target.value);
                        setValidityError(null);
                      }}
                    />
                    {validityError ? (
                      <span
                        id="promo-validity-error"
                        className="field-error"
                        role="alert"
                      >
                        {validityError}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="button button-primary content-side-btn"
                    onClick={handleSaveValidity}
                    disabled={pending || !zoneReady}
                  >
                    Guardar vigencia
                  </button>
                  <button
                    type="button"
                    className="button button-ghost content-side-btn"
                    onClick={() => toggle.mutate(selected)}
                    disabled={pending}
                  >
                    {selected.active ? 'Desactivar promoción' : 'Reactivar promoción'}
                  </button>
                  <button
                    type="button"
                    className="button button-ghost content-side-btn"
                    onClick={() => {
                      startEdit(selected);
                      setSelectedId(null);
                    }}
                  >
                    Editar promoción
                  </button>
                </aside>
              ) : null}
            </div>
          </div>
        ) : null}
      </ContentDialog>
    </section>
  );
}
