import {
  sampleData,
  timeZone,
  today,
  promotion,
  code,
  draft,
  mockEndsAt,
  makeDraft,
  makeLongInput,
  makeLongInput2,
  makeDraft2,
  makeDraft3,
  makeDraft4,
  makePrevious,
  mockEndsAt2,
  makePrevious2,
  makePromotionState,
  makePromotionState2,
  makePromotionState3,
  makeOtherCode,
  makeUsedCode,
  makeInactiveCode,
  mockAssignableCodes,
  mockFormatDayKey,
  mockDate,
  mockCode,
  mockValidFrom,
  mockValidUntil,
  mockIsValidDiscountCodeFormat,
  makeCodeDraft,
  makeCodeDraft2,
  makeCodeDraft3,
  makeAError,
  makeCodeDraft4,
  makeValidateDiscountCodeDraft,
  makeCodeDraft5,
  makeCodeDraft6,
  makeCodeDraft7,
  makeDiscountCodeState,
  makeDiscountCodeState2,
  makeDiscountCodeState3,
  makeDiscountCodeState4,
} from './mocks/promotions.mock';
import { describe, expect, it } from 'vitest';
import type { DiscountCode } from '../../src/api/discounts';
import { assignableCodes, discountCodeCreateInput, discountCodeState, discountCodeStateLabel, emptyDiscountCodeDraft, formatDayKey, isValidDiscountCodeFormat, promotionCreateInput, promotionDraftFrom, promotionFilterGroup, promotionState, promotionUpdateInput, validateDiscountCodeDraft, validatePromotionDraft, type DiscountCodeDraft } from '../../src/dashboard/promotions';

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
        { ...current, codeId: sampleData.codeId, spaceId: sampleData.codeId, endsAt: mockEndsAt },
        timeZone,
      ),
    ).toEqual({
      spaceId: null,
      discountCodeId: null,
      endsAt: '2027-01-01T04:59:59.999Z',
    });
  });

  it('valida nombre, descripción y rango de fechas', () => {
    expect(validatePromotionDraft(draft(makeDraft()), today)).toEqual({
      name: 'Escribe el nombre de la promoción.',
    });
    expect(
      validatePromotionDraft(draft({ name: makeLongInput() }), today).name,
    ).toBe('El nombre no puede superar 80 caracteres.');
    expect(
      validatePromotionDraft(draft({ description: makeLongInput2() }), today)
        .description,
    ).toBe('La descripción no puede superar 300 caracteres.');
    expect(
      validatePromotionDraft(draft(makeDraft2()), today)
        .endsAt,
    ).toBe('La fecha de fin no puede ser anterior al inicio.');
    expect(
      validatePromotionDraft(draft(makeDraft3()), today),
    ).toMatchObject({
      startsAt: 'Selecciona la fecha de inicio.',
      endsAt: 'Selecciona la fecha de fin.',
    });
    expect(
      validatePromotionDraft(draft(makeDraft4()), today)
        .endsAt,
    ).toBe('La promoción quedaría vencida desde el inicio.');
  });

  it('conserva la vigencia que no se editó aunque ya esté vencida', () => {
    const previous = makePrevious();
    // El dueño solo cambia el nombre: las fechas viejas no bloquean el guardado.
    expect(
      validatePromotionDraft({ ...previous, name: sampleData.name }, today, {
        previous,
      }),
    ).toEqual({});

    // Si mueve la fecha de fin al pasado, el error sí aparece.
    expect(
      validatePromotionDraft({ ...previous, endsAt: mockEndsAt2 }, today, {
        previous,
      }).endsAt,
    ).toBe('La promoción quedaría vencida desde el inicio.');
  });

  it('permite editar una promoción sin fecha de fin sin inventarle una', () => {
    const previous = makePrevious2();
    expect(
      validatePromotionDraft({ ...previous, name: sampleData.name2 }, today, {
        previous,
      }),
    ).toEqual({});
  });

  it('deriva el estado de la promoción con la fecha de la sede', () => {
    expect(promotionState(promotion, today, timeZone)).toBe('active');
    expect(promotionState(makePromotionState(), today, timeZone)).toBe(
      'inactive',
    );
    expect(
      promotionState(makePromotionState2(), today, timeZone),
    ).toBe('scheduled');
    expect(
      promotionState(makePromotionState3(), today, timeZone),
    ).toBe('expired');
    // Programada sigue contando como vigente en los filtros.
    expect(promotionFilterGroup(sampleData.scheduled)).toBe('active');
    expect(promotionFilterGroup(sampleData.expired)).toBe('inactive');
  });

  it('solo ofrece códigos que no usa otra promoción', () => {
    const otherCode: DiscountCode = makeOtherCode();
    const usedCode: DiscountCode = makeUsedCode();
    const inactiveCode: DiscountCode = makeInactiveCode();

    expect(
      assignableCodes(
        [code, otherCode, usedCode, inactiveCode],
        [promotion],
        null,
      ).map((item) => item.code),
    ).toEqual(['OTRO20']);
    // Al editar su propia promoción, el código que ya tiene sigue disponible.
    expect(
      assignableCodes([code, otherCode], [promotion], mockAssignableCodes).map(
        (item) => item.id,
      ),
    ).toEqual(['code-1', 'code-2']);
  });

  it('formatea días sin pasar por zonas horarias', () => {
    expect(formatDayKey(mockFormatDayKey)).toBe('05/12/2026');
  });
});

describe('códigos: porcentaje, vigencia y estado', () => {
  const now = new Date(mockDate);
  const codeDraft = (patch: Partial<DiscountCodeDraft> = {}): DiscountCodeDraft => ({
    ...emptyDiscountCodeDraft(today),
    code: mockCode,
    percentage: '10',
    validFrom: mockValidFrom,
    validUntil: mockValidUntil,
    ...patch,
  });

  it('normaliza el formato que exige la API', () => {
    expect(isValidDiscountCodeFormat(sampleData.vERANO10Id)).toBe(true);
    expect(isValidDiscountCodeFormat(mockIsValidDiscountCodeFormat)).toBe(true);
    expect(isValidDiscountCodeFormat(sampleData.verano)).toBe(false);
    expect(isValidDiscountCodeFormat(sampleData.ab)).toBe(false);
    expect(isValidDiscountCodeFormat(sampleData.vERANO10)).toBe(false);
  });

  it('valida porcentaje entero, formato y unicidad', () => {
    expect(validateDiscountCodeDraft(codeDraft(), today)).toEqual({});
    expect(
      validateDiscountCodeDraft(codeDraft(makeCodeDraft()), today).percentage,
    ).toBe('El porcentaje debe ser un entero entre 1 y 100.');
    expect(
      validateDiscountCodeDraft(codeDraft(makeCodeDraft2()), today).percentage,
    ).toBe('El porcentaje debe ser un entero entre 1 y 100.');
    expect(
      validateDiscountCodeDraft(codeDraft(makeCodeDraft3()), today).percentage,
    ).toBe('El porcentaje debe ser un entero entre 1 y 100.');
    expect(
      validateDiscountCodeDraft(codeDraft(makeAError()), today).code,
    ).toContain('3 a 32 caracteres');
    expect(
      validateDiscountCodeDraft(codeDraft(makeCodeDraft4()), today, makeValidateDiscountCodeDraft()).code,
    ).toBe('Ya existe un código con ese nombre en esta sede.');
  });

  it('valida la vigencia contra hoy y contra el inicio', () => {
    expect(
      validateDiscountCodeDraft(codeDraft(makeCodeDraft5()), today).validFrom,
    ).toBe('Selecciona el inicio de la vigencia.');
    expect(
      validateDiscountCodeDraft(codeDraft(makeCodeDraft6()), today)
        .validFrom,
    ).toBe('La vigencia no puede empezar en el pasado.');
    expect(
      validateDiscountCodeDraft(
        codeDraft(makeCodeDraft7()),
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
    expect(discountCodeState(makeDiscountCodeState(), now)).toBe('inactive');
    expect(
      discountCodeState(makeDiscountCodeState2(), now),
    ).toBe('scheduled');
    expect(
      discountCodeState(makeDiscountCodeState3(), now),
    ).toBe('expired');
    expect(
      discountCodeState(makeDiscountCodeState4(), now),
    ).toBe('used');
    expect(discountCodeStateLabel(sampleData.used)).toBe('Usado');
    expect(discountCodeStateLabel(sampleData.scheduled)).toBe('Programado');
  });
});
