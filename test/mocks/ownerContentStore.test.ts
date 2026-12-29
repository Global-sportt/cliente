/** @vitest-environment jsdom */
import {
  sampleData,
  VENUE,
  mockCode,
  mockCode2,
  mockClientId,
  mockDate,
  mockCode3,
  mockClientId2,
  mockClientName,
  mockEmail,
} from './mocks/ownerContentStore.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shiftDay, todayKey } from '../../src/mocks/ownerContent';
import {
  createPromoCode,
  ensureOwnerContent,
  isOwnerContentSeeded,
  listPromoCodes,
  listPromotions,
  redeemCode,
  resetOwnerContent,
} from '../../src/mocks/ownerContentStore';

beforeEach(() => {
  resetOwnerContent();
});

describe('siembra de datos demo', () => {
  it('siembra una vez por sede', () => {
    expect(isOwnerContentSeeded(VENUE)).toBe(false);

    ensureOwnerContent(VENUE);
    ensureOwnerContent(VENUE);

    expect(isOwnerContentSeeded(VENUE)).toBe(true);
    expect(listPromotions(VENUE)).toHaveLength(5);
    expect(listPromoCodes(VENUE)).toHaveLength(5);
  });

  it('separa el contenido por sede', () => {
    ensureOwnerContent(VENUE);

    expect(listPromotions(sampleData.otraSede)).toEqual([]);
    expect(listPromoCodes(sampleData.otraSede)).toEqual([]);
  });
});

describe('códigos', () => {
  beforeEach(() => ensureOwnerContent(VENUE));

  it('crea un código abierto', () => {
    const created = createPromoCode({
      establishmentId: VENUE,
      code: mockCode,
      discountType: sampleData.discountType,
      discountValue: sampleData.discountValue,
      expiresAt: shiftDay(todayKey(), sampleData.discountValue),
      maxRedemptions: 20,
      onePerUser: true,
      association: 'none',
      promotionId: sampleData.promotionId,
      clientId: sampleData.promotionId,
    });

    expect(created.code).toBe('NUEVO10');
    expect(created.clientId).toBeNull();
    expect(created.deliveredAt).toBeNull();
    expect(listPromoCodes(VENUE)[0].id).toBe(created.id);
  });

  it('un código de cliente queda marcado como entregado', () => {
    const created = createPromoCode({
      establishmentId: VENUE,
      code: mockCode2,
      discountType: sampleData.discountType2,
      discountValue: sampleData.discountValue2,
      expiresAt: shiftDay(todayKey(), sampleData.discountValue),
      maxRedemptions: 1,
      onePerUser: true,
      association: 'client',
      promotionId: sampleData.promotionId,
      clientId: mockClientId,
    });

    expect(created.clientName).toBe('Carlos Pérez');
    expect(created.deliveredAt).toBeTruthy();
  });

  it('conserva un cliente de API aunque no esté en MOCK_CLIENTS', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockDate));
    const created = createPromoCode({
      establishmentId: VENUE,
      code: mockCode3,
      discountType: sampleData.discountType,
      discountValue: sampleData.discountValue3,
      expiresAt: shiftDay(todayKey(), sampleData.discountValue),
      maxRedemptions: 5,
      onePerUser: true,
      association: 'client',
      promotionId: sampleData.promotionId,
      clientId: mockClientId2,
      clientName: mockClientName,
      clientEmail: mockEmail,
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

    expect(redeemCode(VENUE, sampleData.dieluz20Id, sampleData.nuevoUsuario)).toEqual({ ok: true });
    expect(
      listPromoCodes(VENUE).find((item) => item.code === 'DIELUZ20')!.redeemedBy,
    ).toHaveLength(before.redeemedBy.length + 1);

    expect(redeemCode(VENUE, sampleData.dIELUZ20Id, sampleData.nuevoUsuario)).toEqual({
      ok: false,
      error: 'ALREADY_REDEEMED',
    });
  });

  it('respeta cupo, vencimiento y cliente asignado', () => {
    expect(redeemCode(VENUE, sampleData.aGOTADO5Id, sampleData.u1Id)).toEqual({
      ok: false,
      error: 'EXHAUSTED',
    });
    expect(redeemCode(VENUE, sampleData.pROMO2025Id, sampleData.u1Id)).toEqual({
      ok: false,
      error: 'EXPIRED',
    });
    expect(redeemCode(VENUE, sampleData.cLIENTEVIP, sampleData.u1Id)).toEqual({
      ok: false,
      error: 'NOT_ASSIGNED_CLIENT',
    });
    expect(redeemCode(VENUE, sampleData.cLIENTEVIP, mockClientId)).toEqual({ ok: true });
  });

  it('un código inexistente no encuentra nada', () => {
    expect(redeemCode(VENUE, sampleData.nOEXISTE, sampleData.u1Id)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
  });
});
