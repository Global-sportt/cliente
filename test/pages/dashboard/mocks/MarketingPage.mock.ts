import type {
  MarketingAudiencePreview,
  MarketingCampaign,
  MarketingSendResult,
} from '../../../../src/api/marketing';

export const BANNER_URL =
  'https://cdn.example.test/marketing/banners/banner.jpg';

export const NO_AUDIENCE = {
  cityCode: null,
  cityName: null,
  minAge: null,
  maxAge: null,
} as const;

export const draftCampaign: MarketingCampaign = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Torneo de fin de semana',
  message: 'Inscribe tu equipo y gana horas de cancha.',
  bannerUrl: BANNER_URL,
  status: 'draft',
  audience: { ...NO_AUDIENCE },
  recipients: 0,
  sent: 0,
  failed: 0,
  skipped: 0,
  createdAt: '2026-12-31T10:00:00.000Z',
  updatedAt: '2026-12-31T10:00:00.000Z',
  sentAt: null,
};

export const sentCampaign: MarketingCampaign = {
  ...draftCampaign,
  id: '22222222-2222-4222-8222-222222222222',
  title: 'Vacaciones de mitad de año',
  message: 'Reserva tu cancha con descuento esta semana.',
  status: 'sent',
  recipients: 3,
  sent: 2,
  failed: 1,
  skipped: 0,
  sentAt: '2026-12-31T12:00:00.000Z',
};

export const sendResult: MarketingSendResult = {
  campaign: {
    ...draftCampaign,
    status: 'sent',
    recipients: 2,
    sent: 2,
    sentAt: '2026-12-31T12:00:00.000Z',
  },
  recipients: 2,
  sent: 2,
  failed: 0,
  skipped: 1,
  truncated: false,
};

export const createdCampaign: MarketingCampaign = {
  ...draftCampaign,
  id: '33333333-3333-4333-8333-333333333333',
  title: 'Nueva temporada',
};

export const uploadedBannerUrl =
  'https://cdn.example.test/marketing/banners/nuevo.jpg';

export function bannerFile(): File {
  return new File(['banner'], 'banner.png', { type: 'image/png' });
}

export function invalidBannerFile(): File {
  return new File(['texto'], 'notas.txt', { type: 'text/plain' });
}

export const cities = [
  { code: '05001', name: 'Medellín', department: 'Antioquia' },
  { code: '11001', name: 'Bogotá', department: 'Bogotá D.C.' },
];

export const audiencePreview: MarketingAudiencePreview = {
  audience: { ...NO_AUDIENCE },
  recipients: 5,
  skipped: 1,
  truncated: false,
  maxRecipients: 200,
};
