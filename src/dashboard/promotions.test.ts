import { describe, expect, it } from 'vitest';
import type { DiscountCode, Promotion } from '../api/discounts';
import {
  assignableCodes,
  discountCodeCreateInput,
  discountCodeState,
  discountCodeStateLabel,
  emptyDiscountCodeDraft,
  formatDayKey,
  isValidDiscountCodeFormat,
  promotionCreateInput,
  promotionDraftFrom,
  promotionFilterGroup,
  promotionState,
  promotionUpdateInput,
  validateDiscountCodeDraft,
  validatePromotionDraft,
  type DiscountCodeDraft,
  type PromotionDraft,
} from './promotions';

const timeZone = 'America/Bogota';
const today = '2026-12-05';

const promotion: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos nocturnos',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-21T04:59:59.999Z',
  space: { id: 'space-1', name: 'Cancha Norte', slug: 'norte' },
  discountCode: {
    id: 'code-1',
    code: 'VERANO10',
    percentage: 10,
    active: true,
    usedAt: null,
  },
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const code: DiscountCode = {
  id: 'code-1',
  establishmentId: 'est-1',
  code: 'VERANO10',
  percentage: 10,
  validFrom: '2026-12-01T05:00:00.000Z',
  validUntil: '2027-01-31T04:59:59.999Z',
  active: true,
  usedAt: null,
  usedByBookingId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const draft = (patch: Partial<PromotionDraft> = {}): PromotionDraft => ({
  name: 'Martes de pádel',
  description: 'Doble turno',
  spaceId: 'space-1',
  codeId: '',
  startsAt: '2026-12-05',
  endsAt: '2026-12-20',
  ...patch,
});

describe('promociones: vigencia y formulario', () => {
  it('convierte días locales a la vigencia ISO de la sede', () => {
    expect(promotionCreateInput(draft(), timeZone)).toEqual({
      name: 'Martes de pádel',
      description: 'Doble turno',
      spaceId: 'space-1',
      startsAt: '2026-12-05T05:00:00.000Z',
      endsAt: '2026-12-21T04:59:59.999Z',
    });
  });

  it('precarga el formulario desde la promoción', () => {
    expect(promotionDraftFrom(promotion, timeZone)).toEqual({
      name: 'Noche de fútbol',
      description: 'Partidos nocturnos',
      spaceId: 'space-1',
      codeId: 'code-1',
      startsAt: '2026-12-01',
      endsAt: '2026-12-20',
    });
  });

  it('envía solo los cambios y usa null para desasociar', () => {
    const current = promotionDraftFrom(promotion, timeZone);
    expect(promotionUpdateInput(promotion, current, timeZone)).toEqual({});

    expect(
      promotionUpdateInput(
        promotion,
        { ...current, codeId: '', spaceId: '', endsAt: '2026-12-31' },
        timeZone,
      ),
    ).toEqual({
      spaceId: null,
      discountCodeId: null,
      endsAt: '2027-01-01T04:59:59.999Z',
    });
  });

  it('valida nombre, descripción y rango de fechas', () => {
    expect(validatePromotionDraft(draft({ name: '  ' }), today)).toEqual({
      name: 'Escribe el nombre de la promoción.',
    });
    expect(
      validatePromotionDraft(draft({ name: 'x'.repeat(81) }), today).name,
    ).toBe('El nombre no puede superar 80 caracteres.');
    expect(
      validatePromotionDraft(draft({ description: 'x'.repeat(301) }), today)
        .description,
    ).toBe('La descripción no puede superar 300 caracteres.');
    expect(
      validatePromotionDraft(draft({ startsAt: '2026-12-20', endsAt: '2026-12-10' }), today)
        .endsAt,
    ).toBe('La fecha de fin no puede ser anterior al inicio.');
    expect(
      validatePromotionDraft(draft({ startsAt: '', endsAt: '' }), today),
    ).toMatchObject({
      startsAt: 'Selecciona la fecha de inicio.',
      endsAt: 'Selecciona la fecha de fin.',
    });
    expect(
      validatePromotionDraft(draft({ startsAt: '2026-11-01', endsAt: '2026-12-01' }), today)
        .endsAt,
    ).toBe('La promoción quedaría vencida desde el inicio.');
  });

  it('conserva la vigencia que no se editó aunque ya esté vencida', () => {
    const previous = {
      ...draft(),
      startsAt: '2026-11-01',
      endsAt: '2026-11-20',
    };
    // El dueño solo cambia el nombre: las fechas viejas no bloquean el guardado.
    expect(
      validatePromotionDraft({ ...previous, name: 'Nuevo nombre' }, today, {
        previous,
      }),
    ).toEqual({});

    // Si mueve la fecha de fin al pasado, el error sí aparece.
    expect(
      validatePromotionDraft({ ...previous, endsAt: '2026-12-01' }, today, {
        previous,
      }).endsAt,
    ).toBe('La promoción quedaría vencida desde el inicio.');
  });

  it('permite editar una promoción sin fecha de fin sin inventarle una', () => {
    const previous = { ...draft(), startsAt: '2026-12-01', endsAt: '' };
    expect(
      validatePromotionDraft({ ...previous, name: 'Sin fin' }, today, {
        previous,
      }),
    ).toEqual({});
  });

  it('deriva el estado de la promoción con la fecha de la sede', () => {
    expect(promotionState(promotion, today, timeZone)).toBe('active');
    expect(promotionState({ ...promotion, active: false }, today, timeZone)).toBe(
      'inactive',
    );
    expect(
      promotionState({ ...promotion, startsAt: '2027-01-10T05:00:00.000Z' }, today, timeZone),
    ).toBe('scheduled');
    expect(
      promotionState({ ...promotion, endsAt: '2026-11-30T04:59:59.999Z' }, today, timeZone),
    ).toBe('expired');
    // Programada sigue contando como vigente en los filtros.
    expect(promotionFilterGroup('scheduled')).toBe('active');
    expect(promotionFilterGroup('expired')).toBe('inactive');
  });

  it('solo ofrece códigos que no usa otra promoción', () => {
    const otherCode: DiscountCode = { ...code, id: 'code-2', code: 'OTRO20' };
    const usedCode: DiscountCode = {
      ...code,
      id: 'code-3',
      code: 'USADO5',
      usedAt: '2026-12-02T15:00:00.000Z',
    };
    const inactiveCode: DiscountCode = { ...code, id: 'code-4', active: false };

    expect(
      assignableCodes(
        [code, otherCode, usedCode, inactiveCode],
        [promotion],
        null,
      ).map((item) => item.code),
    ).toEqual(['OTRO20']);
    // Al editar su propia promoción, el código que ya tiene sigue disponible.
    expect(
      assignableCodes([code, otherCode], [promotion], 'promo-1').map(
        (item) => item.id,
      ),
    ).toEqual(['code-1', 'code-2']);
  });

  it('formatea días sin pasar por zonas horarias', () => {
    expect(formatDayKey('2026-12-05')).toBe('05/12/2026');
  });
});

describe('códigos: porcentaje, vigencia y estado', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');
  const codeDraft = (patch: Partial<DiscountCodeDraft> = {}): DiscountCodeDraft => ({
    ...emptyDiscountCodeDraft(today),
    code: 'VERANO10',
    percentage: '10',
    validFrom: '2026-12-06',
    validUntil: '2027-01-15',
    ...patch,
  });

  it('normaliza el formato que exige la API', () => {
    expect(isValidDiscountCodeFormat('VERANO10')).toBe(true);
    expect(isValidDiscountCodeFormat('V-10_A')).toBe(true);
    expect(isValidDiscountCodeFormat('_VERANO')).toBe(false);
    expect(isValidDiscountCodeFormat('AB')).toBe(false);
    expect(isValidDiscountCodeFormat('VERANO 10')).toBe(false);
  });

  it('valida porcentaje entero, formato y unicidad', () => {
    expect(validateDiscountCodeDraft(codeDraft(), today)).toEqual({});
    expect(
      validateDiscountCodeDraft(codeDraft({ percentage: '0' }), today).percentage,
    ).toBe('El porcentaje debe ser un entero entre 1 y 100.');
    expect(
      validateDiscountCodeDraft(codeDraft({ percentage: '10.5' }), today).percentage,
    ).toBe('El porcentaje debe ser un entero entre 1 y 100.');
    expect(
      validateDiscountCodeDraft(codeDraft({ percentage: '101' }), today).percentage,
    ).toBe('El porcentaje debe ser un entero entre 1 y 100.');
    expect(
      validateDiscountCodeDraft(codeDraft({ code: 'A' }), today).code,
    ).toContain('3 a 32 caracteres');
    expect(
      validateDiscountCodeDraft(codeDraft({ code: 'verano10' }), today, [
        { id: 'code-9', code: 'VERANO10' },
      ]).code,
    ).toBe('Ya existe un código con ese nombre en esta sede.');
  });

  it('valida la vigencia contra hoy y contra el inicio', () => {
    expect(
      validateDiscountCodeDraft(codeDraft({ validFrom: '' }), today).validFrom,
    ).toBe('Selecciona el inicio de la vigencia.');
    expect(
      validateDiscountCodeDraft(codeDraft({ validFrom: '2026-12-01' }), today)
        .validFrom,
    ).toBe('La vigencia no puede empezar en el pasado.');
    expect(
      validateDiscountCodeDraft(
        codeDraft({ validFrom: '2026-12-20', validUntil: '2026-12-10' }),
        today,
      ).validUntil,
    ).toBe('El fin debe ser posterior al inicio.');
  });

  it('arma el cuerpo con porcentaje numérico y borde del día local', () => {
    expect(discountCodeCreateInput(codeDraft(), timeZone)).toEqual({
      code: 'VERANO10',
      percentage: 10,
      validFrom: '2026-12-06T05:00:00.000Z',
      validUntil: '2027-01-16T04:59:59.999Z',
    });
  });

  it('calcula el estado del código', () => {
    expect(discountCodeState(code, now)).toBe('active');
    expect(discountCodeState({ ...code, active: false }, now)).toBe('inactive');
    expect(
      discountCodeState({ ...code, validFrom: '2027-02-01T05:00:00.000Z' }, now),
    ).toBe('scheduled');
    expect(
      discountCodeState({ ...code, validUntil: '2026-12-01T05:00:00.000Z' }, now),
    ).toBe('expired');
    expect(
      discountCodeState({ ...code, usedAt: '2026-12-09T15:00:00.000Z' }, now),
    ).toBe('used');
    expect(discountCodeStateLabel('used')).toBe('Usado');
    expect(discountCodeStateLabel('scheduled')).toBe('Programado');
  });
});
