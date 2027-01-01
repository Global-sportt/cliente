import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, logout } from '../../src/api/client';
import {
  createMarketingCampaign,
  fetchMarketingCampaigns,
  previewMarketingAudience,
  sendMarketingCampaign,
  updateMarketingCampaign,
} from '../../src/api/marketing';
import {
  installTransport,
  runLateSessionSwitch,
  runLateSuccessSessionSwitch,
} from './mocks/testTransport.mock';

const campaign = {
  id: 'camp-1',
  title: 'Torneo de fin de semana',
  message: 'Inscribe tu equipo y gana horas de cancha.',
  bannerUrl: 'https://cdn.example.test/marketing/banners/banner.jpg',
  status: 'draft',
  audience: { cityCode: '05001', cityName: 'Medellín', minAge: 18, maxAge: 30 },
  recipients: 0,
  sent: 0,
  failed: 0,
  skipped: 0,
  createdAt: '2026-12-31T10:00:00.000Z',
  updatedAt: '2026-12-31T10:00:00.000Z',
  sentAt: null,
};

const noAudience = {
  cityCode: null,
  cityName: null,
  minAge: null,
  maxAge: null,
};

const input = {
  title: campaign.title,
  message: campaign.message,
  bannerUrl: campaign.bannerUrl,
  audience: { cityCode: '05001', minAge: 18, maxAge: 30 },
};

const preview = {
  audience: campaign.audience,
  recipients: 5,
  skipped: 1,
  truncated: false,
  maxRecipients: 200,
};

const sendResult = {
  campaign: {
    ...campaign,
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

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport(() => ({ status: 200, data: [] }));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('marketing: contrato', () => {
  it('lista las campañas, normaliza la audiencia y descarta filas inválidas', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: [
        campaign,
        { ...campaign, id: 'camp-2', audience: noAudience },
        { ...campaign, id: 'camp-3', audience: { ...campaign.audience, cityCode: '0500' } },
        { ...campaign, id: 'camp-4', audience: { ...campaign.audience, minAge: 10 } },
        { ...campaign, id: 'camp-5', bannerUrl: '' },
        'basura',
      ],
    }));

    const list = await fetchMarketingCampaigns();

    expect(transport.requests.at(-1)!.url).toBe('/admin/marketing/campaigns');
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ id: 'camp-1', status: 'draft' });
    expect(list[1].audience).toEqual(noAudience);
  });

  it('rechaza una lista que no es un arreglo', async () => {
    transport.setHandler(() => ({ status: 200, data: { campaigns: [] } }));

    await expect(fetchMarketingCampaigns()).rejects.toMatchObject({
      status: 502,
      code: 'MARKETING_LIST_CONTRACT_INVALID',
    });
  });

  it('conserva los estados sending y failed y descarta estados desconocidos', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: [
        { ...campaign, id: 'camp-sending', status: 'sending' },
        { ...campaign, id: 'camp-failed', status: 'failed' },
        { ...campaign, id: 'camp-otro', status: 'archivada' },
      ],
    }));

    const list = await fetchMarketingCampaigns();

    expect(list.map((item) => item.status)).toEqual(['sending', 'failed']);
  });

  it('crea, actualiza y envía con la ruta y el cuerpo esperados', async () => {
    transport.setHandler(() => ({ status: 201, data: campaign }));
    await expect(createMarketingCampaign(input)).resolves.toMatchObject({ id: 'camp-1' });
    let request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/admin/marketing/campaigns');
    expect(JSON.parse(request.data as string)).toEqual(input);

    transport.setHandler(() => ({ status: 200, data: campaign }));
    await expect(
      updateMarketingCampaign('camp/1', { title: 'Nuevo' }),
    ).resolves.toMatchObject({ id: 'camp-1' });
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('patch');
    expect(request.url).toBe('/admin/marketing/campaigns/camp%2F1');
    expect(JSON.parse(request.data as string)).toEqual({ title: 'Nuevo' });

    transport.setHandler(() => ({ status: 200, data: sendResult }));
    await expect(sendMarketingCampaign('camp-1')).resolves.toMatchObject({
      recipients: 2,
      sent: 2,
      skipped: 1,
      truncated: false,
    });
    request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/admin/marketing/campaigns/camp-1/send');
  });

  it('valida el contrato de las respuestas de campaña', async () => {
    transport.setHandler(() => ({ status: 201, data: { ...campaign, bannerUrl: '' } }));
    await expect(createMarketingCampaign(input)).rejects.toMatchObject({
      status: 502,
      code: 'MARKETING_CREATE_CONTRACT_INVALID',
    });

    transport.setHandler(() => ({ status: 200, data: null }));
    await expect(updateMarketingCampaign('camp-1', {})).rejects.toMatchObject({
      status: 502,
      code: 'MARKETING_UPDATE_CONTRACT_INVALID',
    });

    transport.setHandler(() => ({ status: 200, data: { ...sendResult, sent: -1 } }));
    await expect(sendMarketingCampaign('camp-1')).rejects.toMatchObject({
      status: 502,
      code: 'MARKETING_SEND_CONTRACT_INVALID',
    });

    transport.setHandler(() => ({ status: 200, data: [] }));
    await expect(sendMarketingCampaign('camp-1')).rejects.toMatchObject({
      status: 502,
      code: 'MARKETING_SEND_CONTRACT_INVALID',
    });
  });

  it('mide la audiencia y valida su contrato', async () => {
    transport.setHandler(() => ({ status: 200, data: preview }));
    await expect(previewMarketingAudience(input.audience)).resolves.toEqual(preview);
    const request = transport.requests.at(-1)!;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/admin/marketing/audience/preview');
    expect(JSON.parse(request.data as string)).toEqual({ audience: input.audience });

    const invalid = [
      null,
      { ...preview, truncated: 'no' },
      { ...preview, recipients: null },
      { ...preview, audience: { ...campaign.audience, cityCode: '0500' } },
      { ...preview, audience: { ...campaign.audience, minAge: 10 } },
    ];
    for (const data of invalid) {
      transport.setHandler(() => ({ status: 200, data }));
      await expect(previewMarketingAudience({})).rejects.toMatchObject({
        status: 502,
        code: 'MARKETING_AUDIENCE_CONTRACT_INVALID',
      });
    }
  });

  it('traduce los errores de acceso, red y timeout del API', async () => {
    transport.setHandler(() => ({
      status: 401,
      data: { code: 'UNAUTHENTICATED', message: 'Sesión vencida.' },
    }));
    const unauthorized = await fetchMarketingCampaigns().catch((error: unknown) => error);
    expect(unauthorized).toBeInstanceOf(ApiError);
    // El refresh falla con 401, la sesión local se limpia y la operación no entrega datos.
    expect(unauthorized).toMatchObject({ status: 401 });

    transport.setHandler(() => ({
      status: 403,
      data: { code: 'PERMISSION_DENIED', message: 'No tienes permiso.' },
    }));
    const forbidden = await createMarketingCampaign(input).catch((error: unknown) => error);
    expect(forbidden).toMatchObject({ status: 403, code: 'PERMISSION_DENIED' });

    transport.setHandler(() => ({ error: 'network' }));
    const network = await sendMarketingCampaign('camp-1').catch((error: unknown) => error);
    expect(network).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });

    transport.setHandler(() => ({ error: 'timeout' }));
    const timeout = await previewMarketingAudience({}).catch((error: unknown) => error);
    expect(timeout).toMatchObject({ status: 0, code: 'TIMEOUT' });
  });
});

describe('marketing: sesión', () => {
  it('descarta la lista si la respuesta llega tras cambiar de sesión', async () => {
    const outcome = await runLateSuccessSessionSwitch(
      transport,
      fetchMarketingCampaigns,
      { url: '/admin/marketing/campaigns', data: [campaign] },
    );
    await logout();

    expect(outcome.error).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(
      outcome.urls.filter((url) => url === '/admin/marketing/campaigns'),
    ).toHaveLength(1);
  });

  it('no reenvía la campaña bajo otra sesión tras un 401 tardío', async () => {
    const { error, urls } = await runLateSessionSwitch(
      transport,
      () => sendMarketingCampaign('camp-1'),
      { url: '/admin/marketing/campaigns/camp-1/send', method: 'post' },
    );

    expect((error as { code?: string }).code).toBe('SESSION_CHANGED');
    expect(
      urls.filter((url) => url === '/admin/marketing/campaigns/camp-1/send'),
    ).toHaveLength(1);
  });
});
