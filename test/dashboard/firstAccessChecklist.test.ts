/** @vitest-environment jsdom */
import {
  establishment,
  space,
  mockEstablishmentId,
  makeEstablishment,
  makeEstablishment2,
  makeInactiveBuildFirstAccessChecklist,
  makeSpace,
  makeSpace2,
  makeSpace3,
  makeFirstAccessChecklistInput,
  makeFirstAccessChecklistInput2,
  makeFirstAccessChecklistInput3,
  mockIsFirstAccessDismissed,
} from './mocks/firstAccessChecklist.mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EstablishmentDetail } from '../../src/api/establishments';
import {
  buildFirstAccessChecklist,
  completedCount,
  dismissFirstAccess,
  firstAccessDismissKey,
  hasPrice,
  hasSchedule,
  isFirstAccessDismissed,
  restoreFirstAccess,
  visibleSteps,
} from '../../src/dashboard/firstAccessChecklist';

beforeEach(() => {
  window.localStorage.clear();
});

describe('checklist de primer acceso', () => {
  it('marca la sede solo con dirección, ciudad y teléfono', () => {
    const step = (detail: EstablishmentDetail) =>
      buildFirstAccessChecklist({
        establishmentId: mockEstablishmentId,
        establishment: detail,
        spaces: [],
      }).find((item) => item.id === 'venue')!;

    expect(step(establishment()).done).toBe(false);
    expect(
      step(establishment(makeEstablishment())).done,
    ).toBe(false);
    expect(
      step(
        establishment(makeEstablishment2()),
      ).done,
    ).toBe(true);
  });

  it('exige una cancha activa y no cuenta los espacios inactivos', () => {
    const steps = buildFirstAccessChecklist(makeInactiveBuildFirstAccessChecklist());

    expect(steps.find((step) => step.id === 'space')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'schedule')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'payment')!.done).toBe(false);
  });

  it('marca horario y precio con datos reales del espacio', () => {
    expect(hasSchedule(space())).toBe(true);
    expect(
      hasSchedule(
        space(makeSpace()),
      ),
    ).toBe(false);
    expect(hasPrice(space())).toBe(true);
    expect(hasPrice(space(makeSpace2()))).toBe(false);
    expect(hasPrice(space(makeSpace3()))).toBe(false);
  });

  it('la llave se muestra solo si aplica la transferencia', () => {
    const withTransfer = buildFirstAccessChecklist(makeFirstAccessChecklistInput());
    expect(withTransfer.some((step) => step.id === 'transferKey')).toBe(true);
    expect(completedCount(visibleSteps(withTransfer))).toBe(3);

    const withoutTransfer = buildFirstAccessChecklist(makeFirstAccessChecklistInput2());
    expect(
      visibleSteps(withoutTransfer).some((step) => step.id === 'transferKey'),
    ).toBe(false);
  });

  it('completa la llave con el valor real de la API', () => {
    const steps = buildFirstAccessChecklist(makeFirstAccessChecklistInput3());

    expect(steps.find((step) => step.id === 'transferKey')!.done).toBe(true);
  });

  it('lleva los pasos de la sede al editor de esa sede, no al listado', () => {
    const steps = buildFirstAccessChecklist(makeFirstAccessChecklistInput());

    const editor = '/panel/establecimientos?editar=est-1#sede-est-1';
    expect(steps.find((step) => step.id === 'venue')!.href).toBe(editor);
    expect(steps.find((step) => step.id === 'transferKey')!.href).toBe(editor);
  });

  it('persiste el descarte por sede y lo puede restaurar', () => {
    expect(isFirstAccessDismissed(mockEstablishmentId)).toBe(false);

    dismissFirstAccess(mockEstablishmentId);

    expect(isFirstAccessDismissed(mockEstablishmentId)).toBe(true);
    expect(window.localStorage.getItem(firstAccessDismissKey(mockEstablishmentId))).toBe('1');
    expect(isFirstAccessDismissed(mockIsFirstAccessDismissed)).toBe(false);

    restoreFirstAccess(mockEstablishmentId);
    expect(isFirstAccessDismissed(mockEstablishmentId)).toBe(false);
  });
});
