import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { fetchResidenceCities, type ResidenceCity } from '../../api/client';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  createMarketingCampaign,
  fetchMarketingCampaigns,
  marketingKeys,
  previewMarketingAudience,
  sendMarketingCampaign,
  updateMarketingCampaign,
  type MarketingAudience,
  type MarketingAudienceInput,
  type MarketingAudiencePreview,
  type MarketingCampaign,
  type MarketingCampaignStatus,
  type MarketingSendResult,
} from '../../api/marketing';
import {
  MARKETING_BANNER_ACCEPT,
  uploadMarketingBanner,
  validateMarketingBannerFile,
} from '../../api/uploads';
import { Alert } from '../../components/Alert';
import { Field } from '../../components/Field';
import { ResidenceCityField } from '../../components/ResidenceCityField';
import { ConfirmDialog } from '../../components/dashboard/ConfirmDialog';
import { useMasterAccess } from '../../dashboard/useMasterAccess';

const TITLE_MIN = 3;
const TITLE_MAX = 80;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 800;
const AGE_MIN = 13;
const AGE_MAX = 100;

const STATUS_LABELS: Record<MarketingCampaignStatus, string> = {
  draft: 'Borrador',
  sending: 'Enviando',
  sent: 'Enviada',
  failed: 'Fallida',
};

const UNKNOWN_SEND_NOTE =
  'No pudimos confirmar si la campaña se envió. Consultamos su estado; no la reenvíes hasta verificarlo.';

const MISSING_SEND_NOTE =
  'La campaña no apareció en la lista; su estado sigue sin confirmar. Vuelve a intentar «Comprobar estado».';

function validateDraft(
  title: string,
  message: string,
  hasBanner: boolean,
): string | null {
  const trimmedTitle = title.trim();
  if (trimmedTitle.length < TITLE_MIN || trimmedTitle.length > TITLE_MAX) {
    return 'El título debe tener entre 3 y 80 caracteres.';
  }
  const trimmedMessage = message.trim();
  if (trimmedMessage.length < MESSAGE_MIN || trimmedMessage.length > MESSAGE_MAX) {
    return 'El mensaje debe tener entre 10 y 800 caracteres.';
  }
  if (!hasBanner) return 'Sube el banner de la campaña.';
  return null;
}

function sendSummary(result: MarketingSendResult): string {
  const parts = [`Enviada a ${result.sent} de ${result.recipients} clientes`];
  if (result.failed > 0) parts.push(`${result.failed} fallidos`);
  if (result.skipped > 0) parts.push(`${result.skipped} omitidos`);
  if (result.truncated) parts.push('había más clientes que el tope por envío');
  return `${parts.join(' · ')}.`;
}

function parseAgeInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : null;
}

function validateAudience(
  cityCode: string,
  citySearchText: string,
  minAgeText: string,
  maxAgeText: string,
  cities: readonly ResidenceCity[] | undefined,
): string | null {
  if (!cityCode && citySearchText.trim()) {
    return 'Selecciona una ciudad de la lista o deja el campo vacío.';
  }
  if (cityCode && cities && !cities.some((city) => city.code === cityCode)) {
    return 'Selecciona la ciudad de la lista.';
  }
  const ranges: Array<[string, string]> = [
    ['La edad mínima', minAgeText],
    ['La edad máxima', maxAgeText],
  ];
  for (const [label, text] of ranges) {
    if (!text.trim()) continue;
    const value = parseAgeInput(text);
    if (value === null || value < AGE_MIN || value > AGE_MAX) {
      return `${label} debe ser un número entero entre ${AGE_MIN} y ${AGE_MAX}.`;
    }
  }
  const min = parseAgeInput(minAgeText);
  const max = parseAgeInput(maxAgeText);
  if (min !== null && max !== null && min > max) {
    return 'La edad mínima no puede superar la edad máxima.';
  }
  return null;
}

/** Texto corto de la audiencia guardada en una campaña. */
function audienceLabel(audience: MarketingAudience): string {
  const parts: string[] = [];
  if (audience.cityName) parts.push(audience.cityName);
  if (audience.minAge !== null && audience.maxAge !== null) {
    parts.push(`${audience.minAge} a ${audience.maxAge} años`);
  } else if (audience.minAge !== null) {
    parts.push(`Desde ${audience.minAge} años`);
  } else if (audience.maxAge !== null) {
    parts.push(`Hasta ${audience.maxAge} años`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Todos los clientes';
}

function previewSummary(preview: MarketingAudiencePreview): string {
  const parts = [`Se enviará a ${preview.recipients} clientes`];
  if (preview.skipped > 0) parts.push(`${preview.skipped} omitidos`);
  if (preview.truncated) parts.push(`tope de ${preview.maxRecipients} por envío`);
  return `${parts.join(' · ')}.`;
}

function ageInputValue(age: number | null): string {
  return age === null ? '' : String(age);
}

/**
 * Compara una edad escrita con la guardada usando la misma normalización del
 * guardado (`18.0` y `18` son la misma edad). Un texto inválido sigue contando
 * como cambio pendiente.
 */
function ageInputDiffers(text: string, saved: number | null): boolean {
  const trimmed = text.trim();
  if (!trimmed) return saved !== null;
  const parsed = parseAgeInput(trimmed);
  return parsed === null || parsed !== saved;
}

/** Compara el formulario con la campaña guardada para detectar cambios sin guardar. */
function hasUnsavedChanges(
  campaign: MarketingCampaign,
  form: {
    title: string;
    message: string;
    bannerUrl: string;
    bannerFile: File | null;
    cityCode: string;
    citySearch: string;
    minAge: string;
    maxAge: string;
  },
): boolean {
  return (
    form.title.trim() !== campaign.title ||
    form.message.trim() !== campaign.message ||
    form.bannerFile !== null ||
    form.bannerUrl !== campaign.bannerUrl ||
    form.cityCode !== (campaign.audience.cityCode ?? '') ||
    form.citySearch.trim() !== '' ||
    ageInputDiffers(form.minAge, campaign.audience.minAge) ||
    ageInputDiffers(form.maxAge, campaign.audience.maxAge)
  );
}

function sendStatusMessage(campaign: MarketingCampaign): string {
  if (campaign.status === 'sent') {
    return `Enviada a ${campaign.sent} de ${campaign.recipients} clientes.`;
  }
  if (campaign.status === 'sending') {
    return 'La campaña quedó en envío. Actualizamos su estado; no se puede reenviar.';
  }
  return 'La campaña quedó fallida. Revisa la lista antes de intentar otra.';
}

/**
 * Marketing del Maestro.
 *
 * Define la plantilla publicitaria (título, mensaje y banner) y la envía por
 * WhatsApp a los clientes registrados con la plantilla aprobada. Solo el
 * Maestro (`marketing:manage`, plataforma) entra a la vista; el envío no se
 * repite y pide confirmación porque escribe a todos los clientes.
 */
export function MarketingPage() {
  const { isMaster, checking, error, denied } = useMasterAccess();
  const queryClient = useQueryClient();
  const cityRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [cityCode, setCityCode] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sendNote, setSendNote] = useState<string | null>(null);
  const [pendingSend, setPendingSend] = useState<MarketingCampaign | null>(null);
  const [unknownSendId, setUnknownSendId] = useState<string | null>(null);
  const [checkingSend, setCheckingSend] = useState(false);

  const campaigns = useQuery({
    queryKey: marketingKeys.list(),
    queryFn: fetchMarketingCampaigns,
    enabled: isMaster,
    retry: (failureCount, queryError) => shouldRetry(failureCount, queryError),
  });

  const cities = useQuery({
    queryKey: ['residence-cities', 'CO'],
    queryFn: fetchResidenceCities,
    enabled: isMaster,
    staleTime: Infinity,
    retry: false,
  });

  const audienceProblem = validateAudience(
    cityCode,
    citySearch,
    minAge,
    maxAge,
    cities.data,
  );
  const audience = useMemo<MarketingAudienceInput>(
    () => ({
      cityCode: cityCode || null,
      minAge: parseAgeInput(minAge),
      maxAge: parseAgeInput(maxAge),
    }),
    [cityCode, minAge, maxAge],
  );

  const preview = useQuery({
    queryKey: marketingKeys.audiencePreview(audience),
    queryFn: () => previewMarketingAudience(audience),
    enabled: isMaster && audienceProblem === null,
    retry: false,
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: marketingKeys.list() });

  const create = useMutation({
    mutationFn: createMarketingCampaign,
    onSuccess: async (created) => {
      setDone(`Campaña «${created.title}» guardada como borrador.`);
      await refresh();
    },
  });

  const update = useMutation({
    mutationFn: (input: {
      campaignId: string;
      title: string;
      message: string;
      bannerUrl: string;
      audience: MarketingAudienceInput;
    }) =>
      updateMarketingCampaign(input.campaignId, {
        title: input.title,
        message: input.message,
        bannerUrl: input.bannerUrl,
        audience: input.audience,
      }),
    onSuccess: async (updated) => {
      setDone(`Campaña «${updated.title}» actualizada.`);
      await refresh();
    },
  });

  const send = useMutation({
    mutationFn: sendMarketingCampaign,
    onSuccess: async (result) => {
      setPendingSend(null);
      setUnknownSendId(null);
      setSendNote(null);
      setDone(sendSummary(result));
      if (selectedId === result.campaign.id) resetForm();
      await refresh();
    },
    onError: async (error, campaignId) => {
      setPendingSend(null);
      await reconcileSend(campaignId, error);
    },
  });

  const busy = uploading || create.isPending || update.isPending;
  // Sin la consulta de campañas no se opera: un 404 deja la vista bloqueada.
  const locked = busy || !campaigns.isSuccess;

  /**
   * El envío pudo procesarse aunque la respuesta se pierda: se refresca la
   * campaña y, mientras su estado no esté confirmado, no se ofrece reenviar.
   */
  async function reconcileSend(campaignId: string, error: unknown) {
    setUnknownSendId(campaignId);
    setCheckingSend(true);
    setDone(null);
    setSendNote(null);
    try {
      const latest = await queryClient.fetchQuery({
        queryKey: marketingKeys.list(),
        queryFn: fetchMarketingCampaigns,
        staleTime: 0,
      });
      const current = latest.find((campaign) => campaign.id === campaignId);
      if (!current) {
        // Sin la campaña en la respuesta no hay estado confirmado: se conserva
        // el bloqueo y la acción para volver a comprobarlo.
        setSendNote(MISSING_SEND_NOTE);
        return;
      }
      if (current.status === 'draft') {
        setUnknownSendId(null);
        setSendNote(
          error ? apiMessage(error) : 'La campaña sigue en borrador.',
        );
        return;
      }
      setUnknownSendId(null);
      setSendNote(null);
      setDone(sendStatusMessage(current));
    } catch {
      // Si no se pudo verificar, el envío queda bloqueado para esa campaña.
    } finally {
      setCheckingSend(false);
    }
  }

  function resetForm() {
    setSelectedId(null);
    setTitle('');
    setMessage('');
    setBannerUrl('');
    setBannerFile(null);
    setBannerPreview(null);
    setCityCode('');
    setCitySearch('');
    setMinAge('');
    setMaxAge('');
    setFormError(null);
    create.reset();
    update.reset();
  }

  function selectCampaign(campaign: MarketingCampaign) {
    if (locked) return;
    // Cambiar de contexto limpia los errores/éxitos de las mutaciones previas.
    create.reset();
    update.reset();
    setSelectedId(campaign.id);
    setTitle(campaign.title);
    setMessage(campaign.message);
    setBannerUrl(campaign.bannerUrl);
    setBannerFile(null);
    setBannerPreview(null);
    setCityCode(campaign.audience.cityCode ?? '');
    setCitySearch('');
    setMinAge(ageInputValue(campaign.audience.minAge));
    setMaxAge(ageInputValue(campaign.audience.maxAge));
    setFormError(null);
    setDone(null);
  }

  function chooseBanner(file: File | null) {
    setFormError(null);
    if (!file || locked) return;
    const validation = validateMarketingBannerFile(file);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }
    if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;
    setDone(null);
    setSendNote(null);
    const problem =
      validateDraft(title, message, Boolean(bannerFile || bannerUrl)) ??
      audienceProblem;
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);

    const startedFor = selectedId;
    let finalBanner = bannerUrl;
    try {
      if (bannerFile) {
        setUploading(true);
        finalBanner = await uploadMarketingBanner(bannerFile);
        setBannerUrl(finalBanner);
        setBannerFile(null);
      }
    } catch (uploadError) {
      setFormError(apiMessage(uploadError));
      setUploading(false);
      return;
    }
    setUploading(false);

    const payload = {
      title: title.trim(),
      message: message.trim(),
      bannerUrl: finalBanner,
      audience,
    };
    try {
      if (startedFor) {
        await update.mutateAsync({ campaignId: startedFor, ...payload });
      } else {
        await create.mutateAsync(payload);
        resetForm();
      }
    } catch {
      // El aviso lee create/update.error.
    }
  }


  if (checking) {
    return <p className="dash-empty">Comprobando el acceso del maestro…</p>;
  }

  if (!isMaster) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Marketing</h2>
            <p>Solo el maestro puede enviar mensajes publicitarios por WhatsApp.</p>
          </div>
        </header>
        {denied ? (
          <p className="dash-empty">Tu cuenta no tiene permiso de maestro.</p>
        ) : (
          <Alert error={error} />
        )}
      </section>
    );
  }

  const list = campaigns.data ?? [];
  const editing = selectedId !== null;
  const selectedCampaign =
    selectedId === null
      ? null
      : (list.find((campaign) => campaign.id === selectedId) ?? null);
  const dirty =
    selectedCampaign !== null &&
    hasUnsavedChanges(selectedCampaign, {
      title,
      message,
      bannerUrl,
      bannerFile,
      cityCode,
      citySearch,
      minAge,
      maxAge,
    });
  const bannerSource = bannerPreview ?? bannerUrl;

  function openSend(campaign: MarketingCampaign) {
    // Mientras un envío siga sin confirmar no se inicia otro y el aviso con
    // «Comprobar estado» debe permanecer visible.
    if (locked || dirty || unknownSendId !== null) return;
    send.reset();
    setSendNote(null);
    setPendingSend(campaign);
  }
  const previewText = audienceProblem
    ? audienceProblem
    : preview.isFetching
      ? 'Contando clientes…'
      : preview.error
        ? apiMessage(preview.error)
        : preview.data
          ? previewSummary(preview.data)
          : 'Sin ciudad ni edades se envía a todos los clientes registrados con celular.';

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Marketing</h2>
          <p>
            Define la plantilla publicitaria (título, mensaje y banner) y envíala por
            WhatsApp a los clientes registrados con la plantilla aprobada.
          </p>
        </div>
      </header>

      {done && (
        <p className="dash-password-done" role="status">
          {done}
        </p>
      )}
      {(sendNote || unknownSendId) && (
        <div className="dash-form-error" role="alert">
          <p>{sendNote ?? UNKNOWN_SEND_NOTE}</p>
          {unknownSendId && (
            <button
              type="button"
              className="dash-payment-secondary"
              onClick={() => void reconcileSend(unknownSendId, null)}
              disabled={checkingSend}
            >
              {checkingSend ? 'Comprobando…' : 'Comprobar estado'}
            </button>
          )}
        </div>
      )}

      <div className="dash-split">
        <form
          className="dash-card dash-settings"
          onSubmit={(event) => void onSubmit(event)}
        >
          <h2>{editing ? 'Editar campaña' : 'Nueva campaña'}</h2>
          <p>
            El banner es la cabecera de imagen de la plantilla de WhatsApp; el título y
            el mensaje van en el cuerpo.
          </p>
          <Field
            label="Título"
            name="marketing-title"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Torneo de fin de semana"
            disabled={locked}
          />
          <label>
            Mensaje
            <textarea
              name="marketing-message"
              rows={5}
              maxLength={MESSAGE_MAX}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Inscribe tu equipo y gana horas de cancha."
              disabled={locked}
            />
          </label>
          <div className="branding-field">
            <span className="branding-field-label">Banner</span>
            {bannerSource ? (
              <img
                className="branding-banner-preview"
                src={bannerSource}
                alt="Banner de la campaña"
              />
            ) : (
              <span className="branding-placeholder">Sin banner</span>
            )}
            <label className="branding-file">
              Subir banner
              <input
                type="file"
                accept={MARKETING_BANNER_ACCEPT}
                aria-label="Subir banner"
                disabled={locked}
                onChange={(event: ChangeEvent<HTMLInputElement>) => {
                  const file = event.target.files?.[0] ?? null;
                  // Permite volver a elegir el mismo archivo después de limpiar el formulario.
                  event.target.value = '';
                  chooseBanner(file);
                }}
              />
            </label>
          </div>
          <fieldset className="marketing-audience">
            <legend>Audiencia</legend>
            <p>
              Sin ciudad ni edades se envía a todos los clientes registrados con
              celular.
            </p>
            <ResidenceCityField
              ref={cityRef}
              name="marketing-city"
              cities={cities.data ?? []}
              value={cityCode}
              onChange={setCityCode}
              search={citySearch}
              onSearchChange={setCitySearch}
              onBlur={() => undefined}
              loading={cities.isFetching && !cities.data}
              onRetry={cities.isError ? () => void cities.refetch() : undefined}
              leading={<MapPin size={16} aria-hidden="true" />}
              label="Ciudad (opcional)"
              required={false}
              error={cities.isError ? 'No se pudo cargar la lista de ciudades.' : undefined}
              disabled={locked}
            />
            {cityCode && (
              <button
                type="button"
                className="dash-payment-secondary"
                onClick={() => setCityCode('')}
                disabled={locked}
              >
                Todas las ciudades
              </button>
            )}
            <div className="marketing-age-range">
              <Field
                label="Edad mínima (opcional)"
                name="marketing-min-age"
                type="number"
                inputMode="numeric"
                min={AGE_MIN}
                max={AGE_MAX}
                value={minAge}
                onChange={(event) => setMinAge(event.target.value)}
                placeholder="18"
                disabled={locked}
              />
              <Field
                label="Edad máxima (opcional)"
                name="marketing-max-age"
                type="number"
                inputMode="numeric"
                min={AGE_MIN}
                max={AGE_MAX}
                value={maxAge}
                onChange={(event) => setMaxAge(event.target.value)}
                placeholder="30"
                disabled={locked}
              />
            </div>
            <p className="dash-field-hint" role="status">
              {previewText}
            </p>
          </fieldset>
          {formError && <p className="dash-form-error">{formError}</p>}
          <Alert error={editing ? update.error : create.error} />
          <div className="marketing-actions">
            <button className="dash-lime" type="submit" disabled={locked}>
              {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear campaña'}
            </button>
            {editing && (
              <button
                type="button"
                className="dash-payment-secondary"
                onClick={resetForm}
                disabled={locked}
              >
                Cancelar edición
              </button>
            )}
          </div>
        </form>

        <div className="dash-card">
          <h3>Campañas</h3>
          {campaigns.isPending && <p className="dash-empty">Cargando campañas…</p>}
          {campaigns.error && (
            <p className="dash-form-error" role="alert">
              {apiMessage(campaigns.error)}
            </p>
          )}
          {campaigns.data && list.length === 0 && (
            <p className="dash-empty">Todavía no hay campañas.</p>
          )}
          {list.length > 0 && (
            <ul className="dash-password-list">
              {list.map((campaign) => (
                <li key={campaign.id}>
                  <div className="marketing-campaign">
                    <img
                      className="marketing-campaign-banner"
                      src={campaign.bannerUrl}
                      alt=""
                    />
                    <div className="marketing-campaign-body">
                      <strong>{campaign.title}</strong>
                      <small>{STATUS_LABELS[campaign.status]}</small>
                      <p>{campaign.message}</p>
                      <small>Audiencia: {audienceLabel(campaign.audience)}</small>
                      {campaign.sentAt && (
                        <small>
                          {campaign.sent} enviados · {campaign.failed} fallidos ·{' '}
                          {campaign.skipped} omitidos
                        </small>
                      )}
                    </div>
                    {campaign.status === 'draft' && (
                      <div className="marketing-actions">
                        <button
                          type="button"
                          className="dash-payment-secondary"
                          onClick={() => selectCampaign(campaign)}
                          disabled={locked}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="dash-lime"
                          onClick={() => openSend(campaign)}
                          disabled={
                            locked || dirty || unknownSendId !== null
                          }
                        >
                          Enviar por WhatsApp
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={pendingSend !== null}
        title="Enviar campaña por WhatsApp"
        description={
          pendingSend
            ? `Se enviará «${pendingSend.title}» con el banner y el mensaje a los clientes registrados con celular. Audiencia: ${audienceLabel(pendingSend.audience)}. Un envío no se puede repetir.`
            : ''
        }
        confirmLabel={send.isPending ? 'Enviando…' : 'Enviar'}
        tone="primary"
        busy={send.isPending}
        error={send.error ? apiMessage(send.error) : null}
        onConfirm={() => {
          if (pendingSend && !send.isPending && !dirty) {
            send.mutate(pendingSend.id);
          }
        }}
        onClose={() => {
          if (!send.isPending) setPendingSend(null);
        }}
      />
    </section>
  );
}

