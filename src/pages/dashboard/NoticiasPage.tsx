import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { ContentDialog } from '../../components/dashboard/content/ContentDialog';
import { ContentImageField } from '../../components/dashboard/content/ContentImageField';
import {
  CalendarGlyph,
  CloseGlyph,
  EyeGlyph,
  MegaphoneGlyph,
  PencilGlyph,
  PowerGlyph,
} from '../../components/dashboard/content/ContentIcons';
import {
  CategoryChip,
  ContentField,
  ContentFilters,
  DemoBadge,
  StatusPill,
  type ContentFilterCounts,
} from '../../components/dashboard/content/ContentUi';
import { useCapabilities } from '../../auth/useCapabilities';
import { usePermissions } from '../../auth/usePermissions';
import { useOwnerContent } from '../../dashboard/useOwnerContent';
import { useVenueContext } from '../../dashboard/useVenueContext';
import {
  contentLabel,
  contentState,
  formatDate,
  matchesFilter,
  MOCK_CITY,
  NEWS_CATEGORIES,
  shiftDay,
  todayKey,
  validateNewsDraft,
  type ContentFilter,
  type FieldErrors,
  type NewsCategory,
  type NewsDraft,
  type NewsItem,
  type NewsScope,
} from '../../mocks/ownerContent';
import {
  createNews,
  setNewsStatus,
  updateNews,
} from '../../mocks/ownerContentStore';

const TITLE_LIMIT = 160;

function emptyDraft(scope: NewsScope = 'venue'): NewsDraft {
  return {
    title: '',
    category: '',
    body: '',
    imageUrl: null,
    endsAt: shiftDay(todayKey(), 7),
    scope,
  };
}

export function NoticiasPage() {
  const data = useVenueContext();
  const content = useOwnerContent(data.establishmentId);
  const capabilities = useCapabilities(data.establishmentId);
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const toast = useToast();
  const today = data.today ?? todayKey();

  const canPublishVenue =
    capabilities.requireCapability('noticias.crear') &&
    permissions.requirePermission('news:create', { scope: 'tenant' });
  // Publicar para todo el portal exige alcance de plataforma, no de sede, y la
  // misma capacidad del plan que una noticia de sede.
  const canPublishGeneral =
    capabilities.requireCapability('noticias.crear') &&
    permissions.permissions['news:create'] === 'platform';
  const canPublish = canPublishVenue || canPublishGeneral;
  const checkingPermissions = capabilities.isLoading || permissions.isLoading;

  const [draft, setDraft] = useState<NewsDraft>(emptyDraft);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ContentFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [validity, setValidity] = useState('');
  const [validityError, setValidityError] = useState<string | null>(null);

  // La selección pertenece a una sede: al cambiarla, el diálogo y el borrador
  // anteriores dejan de ser válidos aunque el componente siga montado.
  useEffect(() => {
    setSelectedId(null);
    setEditingId(null);
    setDraft(emptyDraft());
    setErrors({});
    setValidityError(null);
  }, [data.establishmentId]);

  const selected = content.news.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    setValidity(selected?.endsAt ?? '');
    setValidityError(null);
  }, [selected?.id, selected?.endsAt]);

  const counts = useMemo<ContentFilterCounts>(() => {
    let active = 0;
    for (const item of content.news) {
      if (contentState(item.status, item.endsAt, today) === 'active') active += 1;
    }
    return {
      all: content.news.length,
      active,
      inactive: content.news.length - active,
    };
  }, [content.news, today]);

  const visible = content.news.filter((item) =>
    matchesFilter(contentState(item.status, item.endsAt, today), filter),
  );

  const startEdit = (item: NewsItem) => {
    setEditingId(item.id);
    setErrors({});
    setDraft({
      title: item.title,
      category: item.category,
      body: item.body,
      imageUrl: item.imageUrl,
      endsAt: item.endsAt,
      scope: item.scope,
    });
    document
      .getElementById('news-form')
      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const reset = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setErrors({});
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data.establishmentId) return;

    const nextErrors = validateNewsDraft(draft, today);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const category = draft.category as NewsCategory;
    const scope: NewsScope = canPublishGeneral ? draft.scope : 'venue';
    if (editingId) {
      updateNews(editingId, {
        title: draft.title.trim(),
        category,
        body: draft.body.trim(),
        imageUrl: draft.imageUrl,
        endsAt: draft.endsAt,
        scope,
        establishmentId: scope === 'general' ? null : data.establishmentId,
      });
      toast.success({
        title: 'Noticia actualizada',
        message: 'Los cambios se verán cuando la API exista; por ahora es local.',
      });
    } else {
      createNews({
        establishmentId: scope === 'general' ? null : data.establishmentId,
        scope,
        title: draft.title.trim(),
        category,
        body: draft.body.trim(),
        imageUrl: draft.imageUrl,
        endsAt: draft.endsAt,
      });
      toast.success({
        title: 'Noticia publicada',
        message:
          scope === 'general'
            ? 'Visible para todo el portal (demo local).'
            : `Visible para jugadores de ${MOCK_CITY} (demo local).`,
      });
    }
    reset();
  };

  const toggle = (item: NewsItem) => {
    const next = item.status === 'active' ? 'inactive' : 'active';
    setNewsStatus(item.id, next);
    toast.success({
      title: next === 'active' ? 'Noticia reactivada' : 'Noticia desactivada',
      message: item.title,
    });
  };

  const saveValidity = () => {
    if (!selected) return;
    if (!validity) {
      setValidityError('Selecciona una fecha de vigencia.');
      return;
    }
    if (validity < today) {
      setValidityError('La vigencia no puede quedar en el pasado.');
      return;
    }
    updateNews(selected.id, { endsAt: validity });
    toast.success({
      title: 'Vigencia actualizada',
      message: `Ahora vence el ${formatDate(validity)}.`,
    });
  };

  return (
    <section className="dash-page content-page">
      <header className="dash-page-head content-page-head">
        <div>
          <h2>
            Noticias <DemoBadge />
          </h2>
          <p>
            Comunica novedades, eventos y mantente en contacto con tus clientes.
            Se mostrarán a los jugadores de {MOCK_CITY}.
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

      {data.establishmentId && !checkingPermissions && !canPublish ? (
        <p className="dash-empty">
          Tu plan o tus permisos no permiten publicar noticias en esta sede.
          Puedes leer el listado, pero no mostramos el formulario porque la API
          rechazaría la publicación.
        </p>
      ) : null}

      {data.establishmentId ? (
        <div
          className={`content-grid${
            canPublish && !checkingPermissions ? '' : ' content-grid-single'
          }`}
        >
          {canPublish && !checkingPermissions ? (
          <section
            className="dash-card content-card"
            aria-labelledby="news-form-title"
            id="news-form"
          >
            <h3 id="news-form-title" className="content-card-title">
              <MegaphoneGlyph /> {editingId ? 'Editar noticia' : 'Crear noticia'}
            </h3>

            <form className="content-form" onSubmit={submit} noValidate>

            {canPublishGeneral ? (
              <ContentField id="news-scope" label="Alcance" required error={errors.scope}>
                <select
                  id="news-scope"
                  value={draft.scope}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      scope: event.target.value as NewsScope,
                    }))
                  }
                >
                  <option value="venue">Solo esta sede</option>
                  <option value="general">Todo el portal</option>
                </select>
              </ContentField>
            ) : null}

              <ContentImageField
                value={draft.imageUrl}
                onChange={(imageUrl) => setDraft((current) => ({ ...current, imageUrl }))}
              />

              <ContentField
                id="news-title"
                label="Título"
                required
                error={errors.title}
                counter={`${draft.title.length}/${TITLE_LIMIT}`}
              >
                <input
                  id="news-title"
                  value={draft.title}
                  maxLength={TITLE_LIMIT}
                  aria-invalid={Boolean(errors.title) || undefined}
                  aria-describedby={errors.title ? 'news-title-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title: event.target.value }))
                  }
                />
              </ContentField>

              <ContentField
                id="news-category"
                label="Categoría"
                required
                error={errors.category}
              >
                <select
                  id="news-category"
                  value={draft.category}
                  aria-invalid={Boolean(errors.category) || undefined}
                  aria-describedby={errors.category ? 'news-category-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      category: event.target.value as NewsCategory | '',
                    }))
                  }
                >
                  <option value="">Selecciona una categoría</option>
                  {NEWS_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </ContentField>

              <ContentField id="news-body" label="Contenido" required error={errors.body}>
                <textarea
                  id="news-body"
                  rows={6}
                  maxLength={5000}
                  value={draft.body}
                  aria-invalid={Boolean(errors.body) || undefined}
                  aria-describedby={errors.body ? 'news-body-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, body: event.target.value }))
                  }
                />
              </ContentField>

              <ContentField
                id="news-ends"
                label="Fecha de vigencia"
                required
                error={errors.endsAt}
              >
                <input
                  id="news-ends"
                  type="date"
                  value={draft.endsAt}
                  min={today}
                  aria-invalid={Boolean(errors.endsAt) || undefined}
                  aria-describedby={errors.endsAt ? 'news-ends-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, endsAt: event.target.value }))
                  }
                />
              </ContentField>

              <div className="content-actions">
                <button type="button" className="button button-ghost" onClick={reset}>
                  Limpiar
                </button>
                <button type="submit" className="button button-primary">
                  {editingId ? 'Guardar cambios' : 'Publicar noticia'}
                </button>
              </div>
            </form>
          </section>
          ) : null}

          <section className="dash-card content-card" aria-labelledby="news-list-title">
            <div className="content-list-head">
              <h3 id="news-list-title" className="content-card-title">
                <MegaphoneGlyph /> Listado de noticias
              </h3>
              <ContentFilters value={filter} onChange={setFilter} counts={counts} />
            </div>

            {!content.ready ? (
              <p className="content-empty">Cargando noticias…</p>
            ) : visible.length === 0 ? (
              <p className="content-empty">No hay noticias en este filtro.</p>
            ) : (
              <div className="content-table-wrap">
                <table className="content-table">
                  <thead>
                    <tr>
                      <th scope="col">Imagen</th>
                      <th scope="col">Título</th>
                      <th scope="col">Categoría</th>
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
                            <StatusPill
                              tone={state === 'active' ? 'ok' : state === 'expired' ? 'expired' : 'off'}
                            >
                              {contentLabel(state)}
                            </StatusPill>
                          </td>
                          <td>{formatDate(item.endsAt)}</td>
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
        labelledBy="news-detail-title"
        onClose={() => setSelectedId(null)}
      >
        {selected ? (
          <div className="content-detail">
            <header className="content-detail-head">
              <h2 id="news-detail-title">Detalle de noticia</h2>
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
                    <MegaphoneGlyph size={40} />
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
                    <CalendarGlyph size={16} /> Vigencia: hasta el{' '}
                    {formatDate(selected.endsAt)}
                  </p>
                  <div className="content-detail-copy">
                    <strong>Contenido</strong>
                    <p>{selected.body}</p>
                  </div>
                  <p className="content-detail-note">
                    {selected.demo
                      ? 'Noticia de demostración: se queda en el panel y no se publica en el portal.'
                      : contentState(selected.status, selected.endsAt, today) !== 'active'
                        ? 'Esta noticia no es visible en el portal.'
                        : selected.scope === 'general'
                          ? 'Noticia general activa y visible en todo el portal.'
                          : 'Noticia de la sede activa y visible para sus jugadores.'}
                  </p>
                </div>
              </div>

              <aside className="content-detail-side" aria-label="Acciones de la noticia">
                <div className="content-field">
                  <div className="content-field-head">
                    <label htmlFor="news-validity">Actualizar vigencia</label>
                  </div>
                  <input
                    id="news-validity"
                    type="date"
                    min={today}
                    value={validity}
                    aria-invalid={Boolean(validityError) || undefined}
                    aria-describedby={validityError ? 'news-validity-error' : undefined}
                    onChange={(event) => {
                      setValidity(event.target.value);
                      setValidityError(null);
                    }}
                  />
                  {validityError ? (
                    <span id="news-validity-error" className="field-error" role="alert">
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
                  {selected.status === 'active' ? 'Desactivar noticia' : 'Reactivar noticia'}
                </button>
                <button
                  type="button"
                  className="button button-ghost content-side-btn"
                  onClick={() => {
                    startEdit(selected);
                    setSelectedId(null);
                  }}
                >
                  Editar noticia
                </button>
              </aside>
            </div>
          </div>
        ) : null}
      </ContentDialog>
    </section>
  );
}

function Thumb({ item }: { item: NewsItem }) {
  if (item.imageUrl) {
    return <img className="content-thumb" src={item.imageUrl} alt="" />;
  }
  return (
    <span className="content-thumb content-thumb-empty" aria-hidden="true">
      <MegaphoneGlyph size={18} />
    </span>
  );
}
