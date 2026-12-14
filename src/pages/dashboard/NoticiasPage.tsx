import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCapabilities } from '../../auth/useCapabilities';
import { usePermissions } from '../../auth/usePermissions';
import { useDraftState } from '../../dashboard/useDraftState';
import { shouldRetry } from '../../api/client';
import {
  fetchGeneralNews,
  fetchVenueNews,
  newsErrorMessage,
  newsKeys,
  publishGeneralNews,
  publishVenueNews,
  type NewsItem,
} from '../../api/news';
import { ContentField } from '../../components/dashboard/content/ContentUi';
import {
  CalendarGlyph,
  MegaphoneGlyph,
} from '../../components/dashboard/content/ContentIcons';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { useToast } from '../../components/ToastProvider';
import { useVenueContext } from '../../dashboard/useVenueContext';
import { dayEndIso } from '../../dashboard/venueTime';
import {
  NEWS_BODY_MAX,
  NEWS_TITLE_MAX,
  formatNewsDate,
  newsDateTime,
  validateNewsDraft,
  type NewsScope,
} from '../../public/news';

const LIST_QUERY = { limit: 50 } as const;

interface Draft {
  title: string;
  body: string;
  /** `YYYY-MM-DD` local; vacío = la noticia no caduca. */
  endsAt: string;
  scope: NewsScope;
}

function emptyDraft(): Draft {
  return { title: '', body: '', endsAt: '', scope: 'venue' };
}

/**
 * Convierte el día elegido en el instante de cierre local, que es lo que el API
 * espera (`endsAt` ISO-8601). Sin fecha no se envía la clave.
 *
 * El día es el de la sede: con el navegador en otra zona (UTC, por ejemplo) el
 * 20 de diciembre de Bogotá termina el 21 a las 04:59:59.999Z, no a medianoche
 * UTC.
 * Una noticia general sin sede conserva el respaldo del navegador.
 */
function endsAtInstant(day: string, timeZone?: string | null): string | undefined {
  if (!day) return undefined;
  if (timeZone) return dayEndIso(day, timeZone);
  const local = new Date(`${day}T23:59:59`);
  return Number.isNaN(local.getTime()) ? undefined : local.toISOString();
}

function validateEndsAt(day: string, today: string): string | undefined {
  if (!day) return undefined;
  if (day < today) return 'La vigencia no puede quedar en el pasado.';
  return undefined;
}

/**
 * Noticias del panel: publica contra `api-cu-planes` y lista lo que la sede ya
 * publicó. El API no tiene `PUT`/`DELETE` ni estado: aquí solo se publica y se
 * lee, así que no se ofrecen editar, desactivar ni borrar.
 */
export function NoticiasPage() {
  const data = useVenueContext();
  const capabilities = useCapabilities(data.establishmentId);
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const toast = useToast();
  const queryClient = useQueryClient();
  const today = data.today ?? new Date().toISOString().slice(0, 10);

  // Publicar en la sede exige el permiso de sede y la capacidad del plan; una
  // noticia general solo exige `news:create` de plataforma (sin capacidad).
  const canPublishVenue =
    capabilities.requireCapability('noticias.crear') &&
    permissions.requirePermission('news:create', { scope: 'tenant' });
  /**
   * La noticia general no depende del plan de ninguna sede: si la lectura de
   * capacidades falla o está sin verificar, el Maestro conserva el formulario
   * y la API decide con su propio 403.
   */
  const canPublishGeneral = permissions.requirePermission('news:create', {
    scope: 'platform',
  });
  const canPublish = canPublishVenue || canPublishGeneral;
  const checkingPermissions = capabilities.isLoading || permissions.isLoading;

  const [draft, setDraft, revision] = useDraftState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setDraft(emptyDraft());
    setErrors({});
  }, [data.establishmentId]);

  const venueNews = useQuery({
    queryKey: newsKeys.venue(data.establishmentId ?? '', LIST_QUERY),
    queryFn: () => fetchVenueNews(data.establishmentId!, LIST_QUERY),
    enabled: Boolean(data.establishmentId),
    retry: shouldRetry,
  });

  const generalNews = useQuery({
    queryKey: newsKeys.general(LIST_QUERY),
    queryFn: () => fetchGeneralNews(LIST_QUERY),
    enabled: canPublishGeneral,
    retry: shouldRetry,
  });

  /**
   * Sede del último render: una respuesta tardía de la sede A no escribe en el
   * borrador ni en los errores de la sede B.
   */
  const venueRef = useRef<string | null>(data.establishmentId ?? null);
  venueRef.current = data.establishmentId ?? null;

  const publish = useMutation({
    mutationFn: (input: { title: string; body: string; endsAt?: string; scope: NewsScope }) =>
      input.scope === 'general'
        ? publishGeneralNews({
            title: input.title,
            body: input.body,
            ...(input.endsAt ? { endsAt: input.endsAt } : {}),
          })
        : publishVenueNews(data.establishmentId!, {
            title: input.title,
            body: input.body,
            ...(input.endsAt ? { endsAt: input.endsAt } : {}),
          }),
    onMutate: () => ({
      revision: revision.current,
      venueId: data.establishmentId ?? null,
    }),
    onSuccess: (_created, input, context) => {
      toast.success({
        title: 'Noticia publicada',
        message:
          input.scope === 'general'
            ? 'Ya está en el feed público de todo el portal.'
            : 'Ya está en el feed público de esta sede.',
      });
      // La noticia entra en el listado de la sede donde se publicó (aunque ya
      // no esté activa) y en el feed público.
      const origin = context?.venueId ?? null;
      if (input.scope === 'general') {
        void queryClient.invalidateQueries({ queryKey: newsKeys.generalLists() });
      } else if (origin) {
        void queryClient.invalidateQueries({
          queryKey: newsKeys.venueLists(origin),
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['news', 'public'] });
      // Si el dueño ya escribe en otra sede, ese borrador no se toca.
      if (venueRef.current !== origin || context?.revision !== revision.current) return;
      setDraft(emptyDraft());
      setErrors({});
    },
    onError: (error) => {
      toast.error({ message: newsErrorMessage(error, 'publish') });
    },
  });

  const scope: NewsScope = canPublishVenue
    ? canPublishGeneral
      ? draft.scope
      : 'venue'
    : 'general';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (publish.isPending) return;
    // Una noticia de sede necesita sede; la general la publica el Maestro sin
    // sede y la API la registra con `establishmentId: null`.
    if (scope === 'venue' && !data.establishmentId) return;

    const nextErrors = validateNewsDraft(draft);
    const endsAtError = validateEndsAt(draft.endsAt, today);
    if (endsAtError) nextErrors.endsAt = endsAtError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    publish.mutate({
      title: draft.title.trim(),
      body: draft.body.trim(),
      endsAt: endsAtInstant(draft.endsAt, data.timeZone),
      scope,
    });
  };

  const hasVenue = Boolean(data.establishmentId);
  // Sin sede solo se publica lo general; una noticia de sede no tiene destino.
  const formVisible = canPublish && !checkingPermissions && (hasVenue || canPublishGeneral);

  return (
    <section className="dash-page content-page">
      <header className="dash-page-head content-page-head">
        <div>
          <h2>Noticias</h2>
          <p>
            Comunica novedades, eventos y mantente en contacto con tus clientes.
            Lo que publiques aparece en el portal público
            {canPublishGeneral && !canPublishVenue ? ' de todo el portal.' : ' de las sedes.'}
          </p>
        </div>
        <VenueSwitch />
      </header>

      {data.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}
      {!data.pendingEstablishments && !hasVenue && !canPublishGeneral ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {hasVenue && !checkingPermissions && !canPublish ? (
        <p className="dash-empty">
          Tu plan o tus permisos no permiten publicar noticias en esta sede.
          Puedes leer el listado, pero no mostramos el formulario porque la API
          rechazaría la publicación.
        </p>
      ) : null}

      {hasVenue || formVisible ? (
        <div
          className={`content-grid${
            formVisible ? '' : ' content-grid-single'
          }`}
        >
          {formVisible ? (
            <section
              className="dash-card content-card"
              aria-labelledby="news-form-title"
              id="news-form"
            >
              <h3 id="news-form-title" className="content-card-title">
                <MegaphoneGlyph /> Crear noticia
              </h3>

              <form className="content-form" onSubmit={submit} noValidate>
                {canPublishGeneral && canPublishVenue ? (
                  <ContentField id="news-scope" label="Alcance" required>
                    <select
                      id="news-scope"
                      value={scope}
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

                <ContentField
                  id="news-title"
                  label="Título"
                  required
                  error={errors.title}
                  counter={`${draft.title.length}/${NEWS_TITLE_MAX}`}
                >
                  <input
                    id="news-title"
                    value={draft.title}
                    maxLength={NEWS_TITLE_MAX}
                    aria-invalid={Boolean(errors.title) || undefined}
                    aria-describedby={errors.title ? 'news-title-error' : undefined}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, title: event.target.value }))
                    }
                  />
                </ContentField>

                <ContentField
                  id="news-body"
                  label="Contenido"
                  required
                  error={errors.body}
                  counter={`${draft.body.length}/${NEWS_BODY_MAX}`}
                >
                  <textarea
                    id="news-body"
                    rows={6}
                    maxLength={NEWS_BODY_MAX}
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
                  label="Fecha de fin (opcional)"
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
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => {
                      setDraft(emptyDraft());
                      setErrors({});
                    }}
                  >
                    Limpiar
                  </button>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={publish.isPending}
                  >
                    {publish.isPending ? 'Publicando…' : 'Publicar noticia'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {hasVenue ? (
            <section className="dash-card content-card" aria-labelledby="news-list-title">
              <div className="content-list-head">
                <h3 id="news-list-title" className="content-card-title">
                  <MegaphoneGlyph /> Noticias de esta sede
                </h3>
              </div>

              {venueNews.isPending ? (
                <p className="content-empty" role="status">
                  Cargando noticias…
                </p>
              ) : venueNews.isError ? (
                <>
                  <p className="content-empty" role="alert">
                    {newsErrorMessage(venueNews.error, 'list')}
                  </p>
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => void venueNews.refetch()}
                  >
                    Reintentar
                  </button>
                </>
              ) : venueNews.data.items.length === 0 ? (
                <p className="content-empty">
                  Esta sede todavía no publicó noticias.
                </p>
              ) : (
                <NewsTable items={venueNews.data.items} emptyLabel="" />
              )}
            </section>
          ) : null}
        </div>
      ) : null}

      {canPublishGeneral ? (
        <section
          className="dash-card content-card"
          aria-labelledby="news-general-title"
        >
          <div className="content-list-head">
            <h3 id="news-general-title" className="content-card-title">
              <MegaphoneGlyph /> Noticias generales del portal
            </h3>
          </div>

          {generalNews.isPending ? (
            <p className="content-empty" role="status">
              Cargando noticias generales…
            </p>
          ) : generalNews.isError ? (
            <>
              <p className="content-empty" role="alert">
                {newsErrorMessage(generalNews.error, 'list')}
              </p>
              <button
                type="button"
                className="button button-ghost"
                onClick={() => void generalNews.refetch()}
              >
                Reintentar
              </button>
            </>
          ) : generalNews.data.items.length === 0 ? (
            <p className="content-empty">Todavía no hay noticias generales.</p>
          ) : (
            <NewsTable items={generalNews.data.items} emptyLabel="" />
          )}
        </section>
      ) : null}
    </section>
  );
}

function NewsTable({ items, emptyLabel }: { items: NewsItem[]; emptyLabel: string }) {
  if (items.length === 0) {
    return <p className="content-empty">{emptyLabel}</p>;
  }

  return (
    <div className="content-table-wrap">
      <table className="content-table">
        <thead>
          <tr>
            <th scope="col">Título</th>
            <th scope="col">Publicada</th>
            <th scope="col">Vigencia</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong className="content-row-title">{item.title}</strong>
              </td>
              <td>
                <time dateTime={newsDateTime(item.publishedAt)}>
                  {formatNewsDate(item.publishedAt)}
                </time>
              </td>
              <td>
                {item.endsAt ? (
                  <span>
                    <CalendarGlyph size={14} /> {formatNewsDate(item.endsAt)}
                  </span>
                ) : (
                  'Sin caducidad'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
