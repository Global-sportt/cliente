import { ApiError, requestForCurrentSession } from './client';

/**
 * Marketing del Maestro (`marketing:manage`, solo plataforma).
 *
 * La campaña define la plantilla publicitaria (título, mensaje y banner) que se
 * envía por WhatsApp a los clientes registrados con la plantilla aprobada. El
 * envío no se repite: la API rechaza con 409 una campaña que ya salió.
 */

export type MarketingCampaignStatus = 'draft' | 'sending' | 'sent' | 'failed';

/**
 * Audiencia de una campaña: ciudad (DIVIPOLA) y rango de edad, ambos
 * opcionales. Todo nulo es "todos los clientes registrados".
 */
export interface MarketingAudience {
  cityCode: string | null;
  cityName: string | null;
  minAge: number | null;
  maxAge: number | null;
}

/** Audiencia que se envía a la API (nulo o vacío limpia el filtro). */
export interface MarketingAudienceInput {
  cityCode?: string | null;
  minAge?: number | null;
  maxAge?: number | null;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  message: string;
  bannerUrl: string;
  status: MarketingCampaignStatus;
  audience: MarketingAudience;
  /** Clientes con celular válido a los que se despachó la campaña. */
  recipients: number;
  sent: number;
  failed: number;
  skipped: number;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
}

export interface MarketingCampaignInput {
  title: string;
  message: string;
  bannerUrl: string;
  audience: MarketingAudienceInput;
}

export interface MarketingAudiencePreview {
  audience: MarketingAudience;
  recipients: number;
  skipped: number;
  truncated: boolean;
  maxRecipients: number;
}

export interface MarketingSendResult {
  campaign: MarketingCampaign;
  recipients: number;
  sent: number;
  failed: number;
  skipped: number;
  /** `true` si había más clientes que el tope por envío. */
  truncated: boolean;
}

export const marketingKeys = {
  list: () => ['admin', 'marketing', 'campaigns'] as const,
  audiencePreview: (audience: MarketingAudienceInput) =>
    ['admin', 'marketing', 'audience', 'preview', audience] as const,
};

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function readCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

function readAge(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 13 && value <= 100
    ? value
    : null;
}

function readNullable<T>(raw: unknown, read: (value: unknown) => T | null): T | null | undefined {
  if (raw === null) return null;
  const value = read(raw);
  return value ?? undefined;
}

function normalizeAudience(raw: unknown): MarketingAudience | null {
  if (!isRecord(raw)) return null;
  const cityCode = readNullable(raw.cityCode, (value) =>
    typeof value === 'string' && /^\d{5}$/.test(value) ? value : null,
  );
  const cityName = readNullable(raw.cityName, (value) => readString(value));
  const minAge = readNullable(raw.minAge, readAge);
  const maxAge = readNullable(raw.maxAge, readAge);
  if (
    cityCode === undefined ||
    cityName === undefined ||
    minAge === undefined ||
    maxAge === undefined
  ) {
    return null;
  }
  return { cityCode, cityName, minAge, maxAge };
}

function readStatus(value: unknown): MarketingCampaignStatus | null {
  return value === 'draft' ||
    value === 'sending' ||
    value === 'sent' ||
    value === 'failed'
    ? value
    : null;
}

function normalizeCampaign(raw: unknown): MarketingCampaign | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const title = readString(raw.title);
  const message = readString(raw.message);
  const bannerUrl = readString(raw.bannerUrl);
  const status = readStatus(raw.status);
  const audience = normalizeAudience(raw.audience);
  const recipients = readCount(raw.recipients);
  const sent = readCount(raw.sent);
  const failed = readCount(raw.failed);
  const skipped = readCount(raw.skipped);
  const createdAt = readString(raw.createdAt);
  const updatedAt = readString(raw.updatedAt);
  const sentAt = raw.sentAt === null ? null : readString(raw.sentAt);

  if (
    !id ||
    !title ||
    !message ||
    !bannerUrl ||
    !status ||
    !audience ||
    recipients === null ||
    sent === null ||
    failed === null ||
    skipped === null ||
    !createdAt ||
    !updatedAt ||
    (raw.sentAt !== null && !sentAt)
  ) {
    return null;
  }

  return {
    id,
    title,
    message,
    bannerUrl,
    status,
    audience,
    recipients,
    sent,
    failed,
    skipped,
    createdAt,
    updatedAt,
    sentAt,
  };
}

function requireCampaign(raw: unknown, code: string, message: string): MarketingCampaign {
  const campaign = normalizeCampaign(raw);
  if (!campaign) throw contractError(code, message);
  return campaign;
}

export async function fetchMarketingCampaigns(): Promise<MarketingCampaign[]> {
  const data = await requestForCurrentSession<unknown>('/admin/marketing/campaigns');
  if (!Array.isArray(data)) {
    throw contractError(
      'MARKETING_LIST_CONTRACT_INVALID',
      'La API devolvió una lista de campañas inválida.',
    );
  }
  return data.flatMap((item) => {
    const campaign = normalizeCampaign(item);
    return campaign ? [campaign] : [];
  });
}

export async function createMarketingCampaign(
  input: MarketingCampaignInput,
): Promise<MarketingCampaign> {
  const data = await requestForCurrentSession<unknown>('/admin/marketing/campaigns', {
    method: 'POST',
    data: {
      title: input.title,
      message: input.message,
      bannerUrl: input.bannerUrl,
      audience: input.audience,
    },
  });
  return requireCampaign(
    data,
    'MARKETING_CREATE_CONTRACT_INVALID',
    'La API devolvió una campaña creada inválida.',
  );
}

export async function updateMarketingCampaign(
  campaignId: string,
  input: Partial<MarketingCampaignInput>,
): Promise<MarketingCampaign> {
  const data = await requestForCurrentSession<unknown>(
    `/admin/marketing/campaigns/${encodeURIComponent(campaignId)}`,
    { method: 'PATCH', data: input },
  );
  return requireCampaign(
    data,
    'MARKETING_UPDATE_CONTRACT_INVALID',
    'La API devolvió una campaña actualizada inválida.',
  );
}

export async function previewMarketingAudience(
  audience: MarketingAudienceInput,
): Promise<MarketingAudiencePreview> {
  const data = await requestForCurrentSession<unknown>('/admin/marketing/audience/preview', {
    method: 'POST',
    data: { audience },
  });
  if (!isRecord(data)) {
    throw contractError(
      'MARKETING_AUDIENCE_CONTRACT_INVALID',
      'La API devolvió una medición de audiencia inválida.',
    );
  }
  const normalized = normalizeAudience(data.audience);
  const recipients = readCount(data.recipients);
  const skipped = readCount(data.skipped);
  const maxRecipients = readCount(data.maxRecipients);
  if (
    !normalized ||
    recipients === null ||
    skipped === null ||
    maxRecipients === null ||
    typeof data.truncated !== 'boolean'
  ) {
    throw contractError(
      'MARKETING_AUDIENCE_CONTRACT_INVALID',
      'La API devolvió una medición de audiencia inválida.',
    );
  }
  return {
    audience: normalized,
    recipients,
    skipped,
    truncated: data.truncated,
    maxRecipients,
  };
}

export async function sendMarketingCampaign(
  campaignId: string,
): Promise<MarketingSendResult> {
  const data = await requestForCurrentSession<unknown>(
    `/admin/marketing/campaigns/${encodeURIComponent(campaignId)}/send`,
    { method: 'POST' },
  );
  if (!isRecord(data)) {
    throw contractError(
      'MARKETING_SEND_CONTRACT_INVALID',
      'La API devolvió un resultado de envío inválido.',
    );
  }
  const campaign = normalizeCampaign(data.campaign);
  const recipients = readCount(data.recipients);
  const sent = readCount(data.sent);
  const failed = readCount(data.failed);
  const skipped = readCount(data.skipped);
  if (
    !campaign ||
    recipients === null ||
    sent === null ||
    failed === null ||
    skipped === null ||
    typeof data.truncated !== 'boolean'
  ) {
    throw contractError(
      'MARKETING_SEND_CONTRACT_INVALID',
      'La API devolvió un resultado de envío inválido.',
    );
  }
  return { campaign, recipients, sent, failed, skipped, truncated: data.truncated };
}
