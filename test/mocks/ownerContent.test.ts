import {
  sampleData,
  TODAY,
  code,
  codeDraft,
  promoDraft,
  mockFormatDate,
  mockContentState,
  makeInactiveCode,
  makeCode,
  makeCode2,
  makeDiscountLabel,
  makeDiscountLabel2,
  mockNormalizeCode,
  makeValidatePromotionDraft,
  makeValidatePromotionDraft2,
  makeCodeDraft,
  makeCodeDraft2,
  makeCodeDraft3,
  makeCodeDraft4,
  makeCodeDraft5,
  makeCodeDraft6,
  makeCode3,
  makeCode4,
} from './mocks/ownerContent.mock';
import { describe, expect, it } from 'vitest';
import { contentLabel, contentState, discountLabel, formatDate, generatePromoCode, matchesFilter, normalizeCode, promoCodeLabel, promoCodeState, redeemPromoCode, validatePromoCodeDraft, validatePromotionDraft } from '../../src/mocks/ownerContent';

describe('fechas', () => {
  it('formatea sin cruzar zonas horarias', () => {
    expect(formatDate(mockFormatDate)).toBe('31/12/2026');
    expect(formatDate(sampleData.otraCosa)).toBe('otra-cosa');
  });
});

describe('estados de contenido', () => {
  it('deriva activa, inactiva y vencida', () => {
    expect(contentState(sampleData.active, mockFormatDate, TODAY)).toBe('active');
    expect(contentState(sampleData.inactive, mockFormatDate, TODAY)).toBe('inactive');
    expect(contentState(sampleData.active, mockContentState, TODAY)).toBe('expired');
  });

  it('las vencidas cuentan como inactivas en el filtro', () => {
    expect(matchesFilter(sampleData.expired, sampleData.inactive)).toBe(true);
    expect(matchesFilter(sampleData.expired, sampleData.active)).toBe(false);
    expect(matchesFilter(sampleData.active, sampleData.all)).toBe(true);
  });

  it('etiqueta el estado en español', () => {
    expect(contentLabel(sampleData.active)).toBe('Activa');
    expect(contentLabel(sampleData.expired)).toBe('Vencida');
  });
});

describe('estado de un código', () => {
  it('prioriza inactivo, vencido y agotado', () => {
    expect(promoCodeState(code(), TODAY)).toBe('active');
    expect(promoCodeState(code(makeInactiveCode()), TODAY)).toBe('inactive');
    expect(promoCodeState(code(makeCode()), TODAY)).toBe('expired');
    expect(
      promoCodeState(code(makeCode2()), TODAY),
    ).toBe('exhausted');
    expect(promoCodeLabel(sampleData.exhausted)).toBe('Agotado');
  });
});

describe('descuento', () => {
  it('muestra porcentaje o valor en la moneda indicada', () => {
    expect(discountLabel(makeDiscountLabel())).toBe('20%');
    expect(discountLabel(makeDiscountLabel2())).toBe('$ 20.000');
    expect(
      discountLabel({ discountType: 'fixed', discountValue: 10000 }, 'USD'),
    ).toBe('$ 100,00');
  });
});

describe('código generado', () => {
  it('usa el alfabeto sin caracteres ambiguos', () => {
    const generated = generatePromoCode(sampleData.generatePromoCodeValue, () => 0);
    expect(generated).toBe('AAAAAAAA');
    expect(generatePromoCode(sampleData.generatePromoCodeValue2)).toHaveLength(6);
  });

  it('normaliza a mayúsculas y sin espacios', () => {
    expect(normalizeCode(mockNormalizeCode)).toBe('DIELUZ20');
  });
});

describe('validar promoción', () => {
  it('acepta un borrador completo', () => {
    expect(validatePromotionDraft(promoDraft, TODAY)).toEqual({});
  });

  it('rechaza fin anterior al inicio', () => {
    const errors = validatePromotionDraft(
      makeValidatePromotionDraft(),
      TODAY,
    );
    expect(errors.endsAt).toBeTruthy();
  });

  it('rechaza una promoción que nace vencida', () => {
    const errors = validatePromotionDraft(
      makeValidatePromotionDraft2(),
      TODAY,
    );
    expect(errors.endsAt).toBeTruthy();
  });
});

describe('validar código promocional', () => {
  it('acepta un código válido', () => {
    expect(validatePromoCodeDraft(codeDraft(), TODAY, [])).toEqual({});
  });

  it('rechaza códigos repetidos en la misma sede', () => {
    const errors = validatePromoCodeDraft(codeDraft(makeCodeDraft()), TODAY, [
      code(),
    ]);
    expect(errors.code).toBeTruthy();
  });

  it('valida porcentaje y valor fijo', () => {
    expect(
      validatePromoCodeDraft(codeDraft(makeCodeDraft2()), TODAY, []).discountValue,
    ).toBeTruthy();
    expect(
      validatePromoCodeDraft(
        codeDraft(makeCodeDraft3()),
        TODAY,
        [],
      ).discountValue,
    ).toBeTruthy();
  });

  it('exige vencimiento futuro y cupo válido', () => {
    const errors = validatePromoCodeDraft(
      codeDraft(makeCodeDraft4()),
      TODAY,
      [],
    );
    expect(errors.expiresAt).toBeTruthy();
    expect(errors.maxRedemptions).toBeTruthy();
  });

  it('exige la promoción o el cliente según la asociación', () => {
    expect(
      validatePromoCodeDraft(codeDraft(makeCodeDraft5()), TODAY, [])
        .promotionId,
    ).toBeTruthy();
    expect(
      validatePromoCodeDraft(codeDraft(makeCodeDraft6()), TODAY, []).clientId,
    ).toBeTruthy();
  });
});

describe('reclamar código', () => {
  it('permite el primer reclamo', () => {
    expect(redeemPromoCode(code(), sampleData.u1Id, TODAY)).toEqual({ ok: true });
  });

  it('impide el segundo reclamo del mismo usuario', () => {
    expect(redeemPromoCode(code(makeCode3()), sampleData.u1Id, TODAY)).toEqual({
      ok: false,
      error: 'ALREADY_REDEEMED',
    });
  });

  it('respeta el máximo de reclamos', () => {
    expect(
      redeemPromoCode(code(makeCode2()), sampleData.u3Id, TODAY),
    ).toEqual({ ok: false, error: 'EXHAUSTED' });
  });

  it('respeta vencimiento y estado', () => {
    expect(redeemPromoCode(code(makeCode()), sampleData.u1Id, TODAY)).toEqual({
      ok: false,
      error: 'EXPIRED',
    });
    expect(redeemPromoCode(code(makeInactiveCode()), sampleData.u1Id, TODAY)).toEqual({
      ok: false,
      error: 'INACTIVE',
    });
  });

  it('un código de cliente solo lo reclama ese cliente', () => {
    expect(redeemPromoCode(code(makeCode4()), sampleData.u1Id, TODAY)).toEqual({
      ok: false,
      error: 'NOT_ASSIGNED_CLIENT',
    });
    expect(redeemPromoCode(code(makeCode4()), sampleData.c1Id, TODAY)).toEqual({ ok: true });
  });
});
