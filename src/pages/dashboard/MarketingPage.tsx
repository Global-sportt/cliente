import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  createMarketingCampaign,
  fetchMarketingCampaigns,
  marketingKeys,
  sendMarketingCampaign,
  updateMarketingCampaign,
  type MarketingCampaign,
  type MarketingCampaignStatus,
  type MarketingSendResult,
} from '../../api/marketing';
import {
  SPACE_IMAGE_ACCEPT,
  uploadMarketingBanner,
  validateImageFile,
} from '../../api/uploads';
import { Alert } from '../../components/Alert';
import { Field } from '../../components/Field';
import { ConfirmDialog } from '../../components/dashboard/ConfirmDialog';
import { useMasterAccess } from '../../dashboard/useMasterAccess';

const TITLE_MIN = 3;
const TITLE_MAX = 80;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 800;

const STATUS_LABELS: Record<MarketingCampaignStatus, string> = {
  draft: 'Borrador',
  sending: 'Enviando',
  sent: 'Enviada',
  failed: 'Fallida',
};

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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pendingSend, setPendingSend] = useState<MarketingCampaign | null>(null);
  const campaigns = useQuery({
    queryKey: marketingKeys.list(),
    queryFn: fetchMarketingCampaigns,
    enabled: isMaster,
    retry: (failureCount, queryError) => shouldRetry(failureCount, queryError),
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
    }) =>
      updateMarketingCampaign(input.campaignId, {
        title: input.title,
        message: input.message,
        bannerUrl: input.bannerUrl,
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
      setDone(sendSummary(result));
      if (selectedId === result.campaign.id) resetForm();
      await refresh();
    },
  });

  const busy = uploading || create.isPending || update.isPending;

  function resetForm() {
    setSelectedId(null);
    setTitle('');
    setMessage('');
    setBannerUrl('');
    setBannerFile(null);
    setBannerPreview(null);
    setFormError(null);
  }

  function selectCampaign(campaign: MarketingCampaign) {
    setSelectedId(campaign.id);
    setTitle(campaign.title);
    setMessage(campaign.message);
    setBannerUrl(campaign.bannerUrl);
    setBannerFile(null);
    setBannerPreview(null);
    setFormError(null);
    setDone(null);
  }

  function chooseBanner(file: File | null) {
    setFormError(null);
    if (!file) return;
    const validation = validateImageFile(file);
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
    setDone(null);
    const problem = validateDraft(title, message, Boolean(bannerFile || bannerUrl));
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);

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
    };
    try {
      if (selectedId) {
        await update.mutateAsync({ campaignId: selectedId, ...payload });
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
  const bannerSource = bannerPreview ?? bannerUrl;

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
            disabled={busy}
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
              disabled={busy}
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
                accept={SPACE_IMAGE_ACCEPT}
                aria-label="Subir banner"
                disabled={busy}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  chooseBanner(event.target.files?.[0] ?? null)
                }
              />
            </label>
          </div>
          {formError && <p className="dash-form-error">{formError}</p>}
          <Alert error={create.error ?? update.error} />
          <div className="marketing-actions">
            <button className="dash-lime" type="submit" disabled={busy}>
              {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear campaña'}
            </button>
            {editing && (
              <button
                type="button"
                className="dash-payment-secondary"
                onClick={resetForm}
                disabled={busy}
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
            <p className="dash-form-error">{apiMessage(campaigns.error)}</p>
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
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="dash-lime"
                          onClick={() => setPendingSend(campaign)}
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
            ? `Se enviará «${pendingSend.title}» con el banner y el mensaje a los clientes registrados con celular. Un envío no se puede repetir.`
            : ''
        }
        confirmLabel={send.isPending ? 'Enviando…' : 'Enviar'}
        tone="primary"
        busy={send.isPending}
        error={send.error ? apiMessage(send.error) : null}
        onConfirm={() => {
          if (pendingSend) send.mutate(pendingSend.id);
        }}
        onClose={() => {
          if (!send.isPending) setPendingSend(null);
        }}
      />
    </section>
  );
}

