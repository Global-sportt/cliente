import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { ContentDialog } from '../../components/dashboard/content/ContentDialog';
import { ContentImageField } from '../../components/dashboard/content/ContentImageField';
import {
  CalendarGlyph,
  CloseGlyph,
  EyeGlyph,
  PencilGlyph,
  PowerGlyph,
  TagGlyph,
} from '../../components/dashboard/content/ContentIcons';
import {
  CategoryChip,
  ContentField,
  ContentFilters,
  DemoBadge,
  StatusPill,
  type ContentFilterCounts,
} from '../../components/dashboard/content/ContentUi';
import { useOwnerContent } from '../../dashboard/useOwnerContent';
import { useVenueContext } from '../../dashboard/useVenueContext';
import {
  contentLabel,
  contentState,
  formatDate,
  matchesFilter,
  MOCK_CITY,
  PROMOTION_CATEGORIES,
  shiftDay,
  todayKey,
  validatePromotionDraft,
  type ContentFilter,
  type FieldErrors,
  type Promotion,
  type PromotionCategory,
  type PromotionDraft,
} from '../../mocks/ownerContent';
import {
  createPromotion,
  setPromoCodePromotion,
  setPromotionStatus,
  updatePromotion,
} from '../../mocks/ownerContentStore';

const TITLE_LIMIT = 100;

function emptyDraft(): PromotionDraft {
  return {
    title: '',
    category: '',
    description: '',
    imageUrl: null,
    startsAt: todayKey(),
    endsAt: shiftDay(todayKey(), 7),
    codeId: '',
  };
}

export function PromocionesPage() {
  const data = useVenueContext();
  const content = useOwnerContent(data.establishmentId);
  const toast = useToast();
  const today = data.today ?? todayKey();

  const [draft, setDraft] = useState<PromotionDraft>(emptyDraft);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ContentFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [validity, setValidity] = useState('');
  const [validityError, setValidityError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(null);
    setEditingId(null);
    setDraft(emptyDraft());
    setErrors({});
    setValidityError(null);
  }, [data.establishmentId]);

  const selected =
    content.promotions.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    setValidity(selected?.endsAt ?? '');
    setValidityError(null);
  }, [selected?.id, selected?.endsAt]);

  const counts = useMemo<ContentFilterCounts>(() => {
    let active = 0;
    for (const item of content.promotions) {
      if (contentState(item.status, item.endsAt, today) === 'active') active += 1;
    }
    return {
      all: content.promotions.length,
      active,
      inactive: content.promotions.length - active,
    };
  }, [content.promotions, today]);

  const visible = content.promotions.filter((item) =>
    matchesFilter(contentState(item.status, item.endsAt, today), filter),
  );

  // Solo códigos libres o ya asociados a esta promoción: mover el código de
  // otra promoción cambiaría su descuento sin que su dueño lo espere.
  const availableCodes = content.codes.filter(
    (code) => !code.promotionId || code.promotionId === editingId,
  );

  const startEdit = (item: Promotion) => {
    setEditingId(item.id);
    setErrors({});
    setDraft({
      title: item.title,
      category: item.category,
      description: item.description,
      imageUrl: item.imageUrl,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      codeId:
        content.codes.find((code) => code.promotionId === item.id)?.id ?? '',
    });
    document
      .getElementById('promo-form')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const reset = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setErrors({});
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data.establishmentId) return;

    const nextErrors = validatePromotionDraft(draft, today);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const category = draft.category as PromotionCategory;
    // El código es opcional: la promoción se guarda igual y puede asociarse
    // después desde Códigos. Al elegir uno, se libera el que tuviera antes.
    const syncCode = (promotionId: string) => {
      for (const code of content.codes) {
        if (code.promotionId === promotionId && code.id !== draft.codeId) {
          setPromoCodePromotion(data.establishmentId, code.id, null);
        }
      }
      if (draft.codeId) {
        setPromoCodePromotion(data.establishmentId, draft.codeId, promotionId);
      }
    };

    if (editingId) {
      updatePromotion(editingId, {
        title: draft.title.trim(),
        category,
        description: draft.description.trim(),
        imageUrl: draft.imageUrl,
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
      });
      syncCode(editingId);
      toast.success({
        title: 'Promoción actualizada',
        message: 'Los cambios se verán cuando la API exista; por ahora es local.',
      });
    } else {
      const created = createPromotion({
        establishmentId: data.establishmentId,
        title: draft.title.trim(),
        category,
        description: draft.description.trim(),
        imageUrl: draft.imageUrl,
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
      });
      syncCode(created.id);
      toast.success({
        title: 'Promoción publicada',
        message: `Visible para jugadores de ${MOCK_CITY} (demo local).`,
      });
    }
    reset();
  };

  const toggle = (item: Promotion) => {
    const next = item.status === 'active' ? 'inactive' : 'active';
    setPromotionStatus(item.id, next);
    toast.success({
      title: next === 'active' ? 'Promoción reactivada' : 'Promoción desactivada',
      message: item.title,
    });
  };

  const saveValidity = () => {
    if (!selected) return;
    if (!validity) {
      setValidityError('Selecciona una fecha de fin.');
      return;
    }
    if (validity < selected.startsAt) {
      setValidityError('La fecha de fin no puede ser anterior al inicio.');
      return;
    }
    if (validity < today) {
      setValidityError('La promoción quedaría vencida.');
      return;
    }
    updatePromotion(selected.id, { endsAt: validity });
    toast.success({
      title: 'Vigencia actualizada',
      message: `Ahora termina el ${formatDate(validity)}.`,
    });
  };

  return (
    <section className="dash-page content-page">
      <header className="dash-page-head content-page-head">
        <div>
          <h2>
            Promociones <DemoBadge />
          </h2>
          <p>
            Crea y administra promociones especiales para tus clientes. Se
            mostrarán a los jugadores de {MOCK_CITY}.
          </p>
        </div>
        <VenueSwitch />
      </header>

      {data.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}
      {!data.pendingEstablishments && !data.establishmentId ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {data.establishmentId ? (
        <div className="content-grid">
          <section
            className="dash-card content-card"
            aria-labelledby="promo-form-title"
            id="promo-form"
          >
            <h3 id="promo-form-title" className="content-card-title">
              <TagGlyph /> {editingId ? 'Editar promoción' : 'Crear promoción'}
            </h3>

            <form className="content-form" onSubmit={submit} noValidate>
              <ContentImageField
                value={draft.imageUrl}
                onChange={(imageUrl) => setDraft((current) => ({ ...current, imageUrl }))}
              />

              <ContentField
                id="promo-title"
                label="Título"
                required
                error={errors.title}
                counter={`${draft.title.length}/${TITLE_LIMIT}`}
              >
                <input
                  id="promo-title"
                  value={draft.title}
                  maxLength={TITLE_LIMIT}
                  aria-invalid={Boolean(errors.title) || undefined}
                  aria-describedby={errors.title ? 'promo-title-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title: event.target.value }))
                  }
                />
              </ContentField>

              <ContentField
                id="promo-category"
                label="Categoría"
                required
                error={errors.category}
              >
                <select
                  id="promo-category"
                  value={draft.category}
                  aria-invalid={Boolean(errors.category) || undefined}
                  aria-describedby={errors.category ? 'promo-category-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      category: event.target.value as PromotionCategory | '',
                    }))
                  }
                >
                  <option value="">Selecciona una categoría</option>
                  {PROMOTION_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </ContentField>

              <ContentField
                id="promo-description"
                label="Descripción"
                error={errors.description}
              >
                <textarea
                  id="promo-description"
                  rows={5}
                  maxLength={1000}
                  value={draft.description}
                  aria-invalid={Boolean(errors.description) || undefined}
                  aria-describedby={
                    errors.description ? 'promo-description-error' : undefined
                  }
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                />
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
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        startsAt: event.target.value,
                      }))
                    }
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
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, endsAt: event.target.value }))
                    }
                  />
                </ContentField>
              </div>

              <ContentField
                id="promo-code"
                label="Código de descuento (opcional)"
              >
                <select
                  id="promo-code"
                  value={draft.codeId}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, codeId: event.target.value }))
                  }
                >
                  <option value="">Sin código</option>
                  {availableCodes.map((code) => (
                    <option key={code.id} value={code.id}>
                      {code.code} · {code.discountValue}
                      {code.discountType === 'percent' ? '%' : ' (COP)'}
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  Puedes guardar sin código y asociarlo después desde{' '}
                  <Link to="/panel/codigos">Códigos</Link>.
                </span>
              </ContentField>

              <div className="content-actions">
                <button type="button" className="button button-ghost" onClick={reset}>
                  Limpiar
                </button>
                <button type="submit" className="button button-primary">
                  {editingId ? 'Guardar cambios' : 'Publicar promoción'}
                </button>
              </div>
            </form>
          </section>

          <section className="dash-card content-card" aria-labelledby="promo-list-title">
            <div className="content-list-head">
              <h3 id="promo-list-title" className="content-card-title">
                <TagGlyph /> Listado de promociones
              </h3>
              <ContentFilters value={filter} onChange={setFilter} counts={counts} />
            </div>

            {!content.ready ? (
              <p className="content-empty">Cargando promociones…</p>
            ) : visible.length === 0 ? (
              <p className="content-empty">No hay promociones en este filtro.</p>
            ) : (
              <div className="content-table-wrap">
                <table className="content-table">
                  <thead>
                    <tr>
                      <th scope="col">Imagen</th>
                      <th scope="col">Título</th>
                      <th scope="col">Categoría</th>
                      <th scope="col">Código</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Vigencia</th>
                      <th scope="col">
                        <span className="content-visually-hidden">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => {
                      const state = contentState(item.status, item.endsAt, today);
                      return (
                        <tr key={item.id}>
                          <td>
                            <Thumb item={item} />
                          </td>
                          <td>
                            <strong className="content-row-title">{item.title}</strong>
                          </td>
                          <td>
                            <CategoryChip label={item.category} />
                          </td>
                          <td>
                            {content.codes.find((code) => code.promotionId === item.id)
                              ?.code ?? 'Sin código'}
                          </td>
                          <td>
                            <StatusPill
                              tone={state === 'active' ? 'ok' : state === 'expired' ? 'expired' : 'off'}
                            >
                              {contentLabel(state)}
                            </StatusPill>
                          </td>
                          <td className="content-date-range">
                            {formatDate(item.startsAt)} - {formatDate(item.endsAt)}
                          </td>
                          <td>
                            <div className="content-row-actions">
                              <button
                                type="button"
                                className="content-icon-btn"
                                aria-label={`Ver ${item.title}`}
                                title="Ver detalle"
                                onClick={() => setSelectedId(item.id)}
                              >
                                <EyeGlyph />
                              </button>
                              <button
                                type="button"
                                className="content-icon-btn"
                                aria-label={`Editar ${item.title}`}
                                title="Editar"
                                onClick={() => startEdit(item)}
                              >
                                <PencilGlyph />
                              </button>
                              <button
                                type="button"
                                className="content-icon-btn"
                                aria-label={
                                  item.status === 'active'
                                    ? `Desactivar ${item.title}`
                                    : `Reactivar ${item.title}`
                                }
                                title={item.status === 'active' ? 'Desactivar' : 'Reactivar'}
                                onClick={() => toggle(item)}
                              >
                                <PowerGlyph />
                              </button>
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
                <div className={`content-detail-media${selected.imageUrl ? '' : ' is-empty'}`}>
                  {selected.imageUrl ? (
                    <img src={selected.imageUrl} alt="" />
                  ) : (
                    <TagGlyph size={40} />
                  )}
                </div>
                <div>
                  <h3>{selected.title}</h3>
                  <div className="content-detail-chips">
                    <CategoryChip label={selected.category} />
                    <StatusPill
                      tone={
                        contentState(selected.status, selected.endsAt, today) === 'active'
                          ? 'ok'
                          : 'off'
                      }
                    >
                      {contentLabel(contentState(selected.status, selected.endsAt, today))}
                    </StatusPill>
                  </div>
                  <p className="content-detail-meta">
                    <CalendarGlyph size={16} /> Vigencia:{' '}
                    {formatDate(selected.startsAt)} - {formatDate(selected.endsAt)}
                  </p>
                  <div className="content-detail-copy">
                    <strong>Descripción</strong>
                    <p>{selected.description || 'Sin descripción.'}</p>
                  </div>
                  <p className="content-detail-note">
                    {contentState(selected.status, selected.endsAt, today) === 'active'
                      ? `Esta promoción está activa y visible para tus clientes de ${MOCK_CITY}.`
                      : 'Esta promoción no es visible para los clientes.'}
                  </p>
                </div>
              </div>

              <aside className="content-detail-side" aria-label="Acciones de la promoción">
                <div className="content-field">
                  <div className="content-field-head">
                    <label htmlFor="promo-validity">Actualizar vigencia</label>
                  </div>
                  <input
                    id="promo-validity"
                    type="date"
                    min={selected.startsAt}
                    value={validity}
                    aria-invalid={Boolean(validityError) || undefined}
                    aria-describedby={
                      validityError ? 'promo-validity-error' : undefined
                    }
                    onChange={(event) => {
                      setValidity(event.target.value);
                      setValidityError(null);
                    }}
                  />
                  {validityError ? (
                    <span id="promo-validity-error" className="field-error" role="alert">
                      {validityError}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="button button-primary content-side-btn"
                  onClick={saveValidity}
                >
                  Guardar vigencia
                </button>
                <button
                  type="button"
                  className="button button-ghost content-side-btn"
                  onClick={() => toggle(selected)}
                >
                  {selected.status === 'active'
                    ? 'Desactivar promoción'
                    : 'Reactivar promoción'}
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
            </div>
          </div>
        ) : null}
      </ContentDialog>
    </section>
  );
}

function Thumb({ item }: { item: Promotion }) {
  if (item.imageUrl) {
    return <img className="content-thumb" src={item.imageUrl} alt="" />;
  }
  return (
    <span className="content-thumb content-thumb-empty" aria-hidden="true">
      <TagGlyph size={18} />
    </span>
  );
}
