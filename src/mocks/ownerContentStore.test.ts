/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftDay, todayKey } from './ownerContent';
import {
  createNews,
  createPromoCode,
  ensureOwnerContent,
  isOwnerContentSeeded,
  listNews,
  listPromoCodes,
  listPromotions,
  redeemCode,
  resetOwnerContent,
  setNewsStatus,
  updateNews,
} from './ownerContentStore';

const VENUE = 'est-1';

beforeEach(() => {
  resetOwnerContent();
});

describe('siembra de datos demo', () => {
  it('siembra una vez por sede', () => {
    expect(isOwnerContentSeeded(VENUE)).toBe(false);

    ensureOwnerContent(VENUE);
    ensureOwnerContent(VENUE);

    expect(isOwnerContentSeeded(VENUE)).toBe(true);
    expect(listNews(VENUE)).toHaveLength(5);
    expect(listPromotions(VENUE)).toHaveLength(5);
    expect(listPromoCodes(VENUE)).toHaveLength(5);
  });

  it('separa el contenido por sede', () => {
    ensureOwnerContent(VENUE);

    expect(listNews('otra-sede')).toEqual([]);
  });
});

describe('noticias', () => {
  beforeEach(() => ensureOwnerContent(VENUE));

  it('crea, edita y desactiva', () => {
    const created = createNews({
      establishmentId: VENUE,
      scope: 'venue',
      title: 'Cancha nueva',
      category: 'Eventos',
      body: 'Contenido',
      imageUrl: null,
      endsAt: shiftDay(todayKey(), 5),
    });

    expect(listNews(VENUE)[0].id).toBe(created.id);
    expect(listNews(VENUE)).toHaveLength(6);

    updateNews(created.id, { title: 'Cancha renovada' });
    expect(listNews(VENUE)[0].title).toBe('Cancha renovada');

    setNewsStatus(created.id, 'inactive');
    expect(listNews(VENUE)[0].status).toBe('inactive');
  });
});

describe('códigos', () => {
  beforeEach(() => ensureOwnerContent(VENUE));

  it('crea un código abierto', () => {
    const created = createPromoCode({
      establishmentId: VENUE,
      code: 'nuevo10',
      discountType: 'percent',
      discountValue: 10,
      expiresAt: shiftDay(todayKey(), 10),
      maxRedemptions: 20,
      onePerUser: true,
      association: 'none',
      promotionId: '',
      clientId: '',
    });

    expect(created.code).toBe('NUEVO10');
    expect(created.clientId).toBeNull();
    expect(created.deliveredAt).toBeNull();
    expect(listPromoCodes(VENUE)[0].id).toBe(created.id);
  });

  it('un código de cliente queda marcado como entregado', () => {
    const created = createPromoCode({
      establishmentId: VENUE,
      code: 'VIPCLIENTE',
      discountType: 'fixed',
      discountValue: 2000000,
      expiresAt: shiftDay(todayKey(), 10),
      maxRedemptions: 1,
      onePerUser: true,
      association: 'client',
      promotionId: '',
      clientId: 'client-1',
    });

    expect(created.clientName).toBe('Carlos Pérez');
    expect(created.deliveredAt).toBeTruthy();
  });

  it('conserva un cliente de API aunque no esté en MOCK_CLIENTS', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T17:00:00.000Z'));
    const created = createPromoCode({
      establishmentId: VENUE,
      code: 'APIVIP',
      discountType: 'percent',
      discountValue: 15,
      expiresAt: shiftDay(todayKey(), 10),
      maxRedemptions: 5,
      onePerUser: true,
      association: 'client',
      promotionId: '',
      clientId: 'uuid-from-api',
      clientName: 'Ana API',
      clientEmail: 'ana@api.com',
    });

    expect(created.clientId).toBe('uuid-from-api');
    expect(created.clientName).toBe('Ana API');
    expect(created.clientEmail).toBe('ana@api.com');
    expect(created.deliveredAt).toBe('2026-12-06T17:00:00.000Z');
    vi.useRealTimers();
  });
});

describe('reclamo', () => {
  beforeEach(() => ensureOwnerContent(VENUE));

  it('suma el reclamo y bloquea al mismo usuario', () => {
    const before = listPromoCodes(VENUE).find((item) => item.code === 'DIELUZ20')!;

    expect(redeemCode(VENUE, 'dieluz20', 'nuevo-usuario')).toEqual({ ok: true });
    expect(
      listPromoCodes(VENUE).find((item) => item.code === 'DIELUZ20')!.redeemedBy,
    ).toHaveLength(before.redeemedBy.length + 1);

    expect(redeemCode(VENUE, 'DIELUZ20', 'nuevo-usuario')).toEqual({
      ok: false,
      error: 'ALREADY_REDEEMED',
    });
  });

  it('respeta cupo, vencimiento y cliente asignado', () => {
    expect(redeemCode(VENUE, 'AGOTADO5', 'u1')).toEqual({
      ok: false,
      error: 'EXHAUSTED',
    });
    expect(redeemCode(VENUE, 'PROMO2025', 'u1')).toEqual({
      ok: false,
      error: 'EXPIRED',
    });
    expect(redeemCode(VENUE, 'CLIENTE-VIP', 'u1')).toEqual({
      ok: false,
      error: 'NOT_ASSIGNED_CLIENT',
    });
    expect(redeemCode(VENUE, 'CLIENTE-VIP', 'client-1')).toEqual({ ok: true });
  });

  it('un código inexistente no encuentra nada', () => {
    expect(redeemCode(VENUE, 'NO-EXISTE', 'u1')).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
  });
});
