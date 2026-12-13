import { describe, expect, it } from 'vitest';
import {
  contentLabel,
  contentState,
  discountLabel,
  formatDate,
  generatePromoCode,
  matchesFilter,
  normalizeCode,
  promoCodeLabel,
  promoCodeState,
  redeemPromoCode,
  validateNewsDraft,
  validatePromoCodeDraft,
  validatePromotionDraft,
  type NewsDraft,
  type PromoCode,
  type PromoCodeDraft,
  type PromotionDraft,
} from './ownerContent';

const TODAY = '2026-12-05';

function code(patch: Partial<PromoCode> = {}): PromoCode {
  return {
    id: 'c1',
    establishmentId: 'e1',
    code: 'DIELUZ20',
    discountType: 'percent',
    discountValue: 20,
    expiresAt: '2026-12-31',
    maxRedemptions: 100,
    onePerUser: true,
    promotionId: null,
    clientId: null,
    clientName: null,
    clientEmail: null,
    status: 'active',
    redeemedBy: [],
    deliveredAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

function codeDraft(patch: Partial<PromoCodeDraft> = {}): PromoCodeDraft {
  return {
    code: 'NUEVO20',
    discountType: 'percent',
    discountValue: 20,
    expiresAt: '2026-12-31',
    maxRedemptions: 100,
    onePerUser: true,
    association: 'none',
    promotionId: '',
    clientId: '',
    ...patch,
  };
}

const newsDraft: NewsDraft = {
  title: 'Nuevas canchas',
  category: 'Promociones',
  body: 'Contenido',
  imageUrl: null,
  endsAt: '2026-12-31',
  scope: 'venue',
};

const promoDraft: PromotionDraft = {
  title: 'Descuento',
  category: 'Descuentos',
  description: '',
  imageUrl: null,
  startsAt: '2026-12-05',
  endsAt: '2026-12-12',
};

describe('fechas', () => {
  it('formatea sin cruzar zonas horarias', () => {
    expect(formatDate('2026-12-31')).toBe('31/12/2026');
    expect(formatDate('otra-cosa')).toBe('otra-cosa');
  });
});

describe('estados de contenido', () => {
  it('deriva activa, inactiva y vencida', () => {
    expect(contentState('active', '2026-12-31', TODAY)).toBe('active');
    expect(contentState('inactive', '2026-12-31', TODAY)).toBe('inactive');
    expect(contentState('active', '2026-12-04', TODAY)).toBe('expired');
  });

  it('las vencidas cuentan como inactivas en el filtro', () => {
    expect(matchesFilter('expired', 'inactive')).toBe(true);
    expect(matchesFilter('expired', 'active')).toBe(false);
    expect(matchesFilter('active', 'all')).toBe(true);
  });

  it('etiqueta el estado en español', () => {
    expect(contentLabel('active')).toBe('Activa');
    expect(contentLabel('expired')).toBe('Vencida');
  });
});

describe('estado de un código', () => {
  it('prioriza inactivo, vencido y agotado', () => {
    expect(promoCodeState(code(), TODAY)).toBe('active');
    expect(promoCodeState(code({ status: 'inactive' }), TODAY)).toBe('inactive');
    expect(promoCodeState(code({ expiresAt: '2026-12-01' }), TODAY)).toBe('expired');
    expect(
      promoCodeState(code({ redeemedBy: ['a', 'b'], maxRedemptions: 2 }), TODAY),
    ).toBe('exhausted');
    expect(promoCodeLabel('exhausted')).toBe('Agotado');
  });
});

describe('descuento', () => {
  it('muestra porcentaje o valor en moneda', () => {
    expect(discountLabel({ discountType: 'percent', discountValue: 20 })).toBe('20%');
    expect(discountLabel({ discountType: 'fixed', discountValue: 2000000 })).toBe('$ 20.000');
  });
});

describe('código generado', () => {
  it('usa el alfabeto sin caracteres ambiguos', () => {
    const generated = generatePromoCode(8, () => 0);
    expect(generated).toBe('AAAAAAAA');
    expect(generatePromoCode(6)).toHaveLength(6);
  });

  it('normaliza a mayúsculas y sin espacios', () => {
    expect(normalizeCode('  die luz 20 ')).toBe('DIELUZ20');
  });
});

describe('validar noticia', () => {
  it('acepta un borrador completo', () => {
    expect(validateNewsDraft(newsDraft, TODAY)).toEqual({});
  });

  it('exige título, categoría, contenido y vigencia futura', () => {
    const errors = validateNewsDraft(
      { ...newsDraft, title: 'x', category: '', body: ' ', endsAt: '2026-12-01' },
      TODAY,
    );
    expect(errors.title).toBeTruthy();
    expect(errors.category).toBeTruthy();
    expect(errors.body).toBeTruthy();
    expect(errors.endsAt).toBeTruthy();
  });
});

describe('validar promoción', () => {
  it('acepta un borrador completo', () => {
    expect(validatePromotionDraft(promoDraft, TODAY)).toEqual({});
  });

  it('rechaza fin anterior al inicio', () => {
    const errors = validatePromotionDraft(
      { ...promoDraft, endsAt: '2026-12-04' },
      TODAY,
    );
    expect(errors.endsAt).toBeTruthy();
  });

  it('rechaza una promoción que nace vencida', () => {
    const errors = validatePromotionDraft(
      { ...promoDraft, startsAt: '2026-11-01', endsAt: '2026-11-30' },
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
    const errors = validatePromoCodeDraft(codeDraft({ code: 'dieluz20' }), TODAY, [
      code(),
    ]);
    expect(errors.code).toBeTruthy();
  });

  it('valida porcentaje y valor fijo', () => {
    expect(
      validatePromoCodeDraft(codeDraft({ discountValue: 120 }), TODAY, []).discountValue,
    ).toBeTruthy();
    expect(
      validatePromoCodeDraft(
        codeDraft({ discountType: 'fixed', discountValue: 50 }),
        TODAY,
        [],
      ).discountValue,
    ).toBeTruthy();
  });

  it('exige vencimiento futuro y cupo válido', () => {
    const errors = validatePromoCodeDraft(
      codeDraft({ expiresAt: '2026-12-01', maxRedemptions: 0 }),
      TODAY,
      [],
    );
    expect(errors.expiresAt).toBeTruthy();
    expect(errors.maxRedemptions).toBeTruthy();
  });

  it('exige la promoción o el cliente según la asociación', () => {
    expect(
      validatePromoCodeDraft(codeDraft({ association: 'promotion' }), TODAY, [])
        .promotionId,
    ).toBeTruthy();
    expect(
      validatePromoCodeDraft(codeDraft({ association: 'client' }), TODAY, []).clientId,
    ).toBeTruthy();
  });
});

describe('reclamar código', () => {
  it('permite el primer reclamo', () => {
    expect(redeemPromoCode(code(), 'u1', TODAY)).toEqual({ ok: true });
  });

  it('impide el segundo reclamo del mismo usuario', () => {
    expect(redeemPromoCode(code({ redeemedBy: ['u1'] }), 'u1', TODAY)).toEqual({
      ok: false,
      error: 'ALREADY_REDEEMED',
    });
  });

  it('respeta el máximo de reclamos', () => {
    expect(
      redeemPromoCode(code({ redeemedBy: ['a', 'b'], maxRedemptions: 2 }), 'u3', TODAY),
    ).toEqual({ ok: false, error: 'EXHAUSTED' });
  });

  it('respeta vencimiento y estado', () => {
    expect(redeemPromoCode(code({ expiresAt: '2026-12-01' }), 'u1', TODAY)).toEqual({
      ok: false,
      error: 'EXPIRED',
    });
    expect(redeemPromoCode(code({ status: 'inactive' }), 'u1', TODAY)).toEqual({
      ok: false,
      error: 'INACTIVE',
    });
  });

  it('un código de cliente solo lo reclama ese cliente', () => {
    expect(redeemPromoCode(code({ clientId: 'c1' }), 'u1', TODAY)).toEqual({
      ok: false,
      error: 'NOT_ASSIGNED_CLIENT',
    });
    expect(redeemPromoCode(code({ clientId: 'c1' }), 'c1', TODAY)).toEqual({ ok: true });
  });
});
