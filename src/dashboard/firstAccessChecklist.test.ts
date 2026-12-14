/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EstablishmentDetail, SpaceSummary } from '../api/establishments';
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
} from './firstAccessChecklist';

function establishment(overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function space(overrides: Partial<SpaceSummary> = {}): SpaceSummary {
  return {
    id: 'space-1',
    name: 'Cancha 1',
    slug: 'cancha-1',
    sport: 'Fútbol 5',
    presentationImageUrl: null,
    slotMinutes: 60,
    bufferMinutes: 0,
    basePriceMinor: '8000000',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('checklist de primer acceso', () => {
  it('marca la sede solo con dirección, ciudad y teléfono', () => {
    const step = (detail: EstablishmentDetail) =>
      buildFirstAccessChecklist({
        establishmentId: 'est-1',
        establishment: detail,
        spaces: [],
      }).find((item) => item.id === 'venue')!;

    expect(step(establishment()).done).toBe(false);
    expect(
      step(establishment({ address: 'Calle 1', city: 'Cali' })).done,
    ).toBe(false);
    expect(
      step(
        establishment({
          address: 'Calle 1',
          city: 'Cali',
          contactPhone: '3001234567',
        }),
      ).done,
    ).toBe(true);
  });

  it('exige una cancha activa y no cuenta los espacios inactivos', () => {
    const steps = buildFirstAccessChecklist({
      establishmentId: 'est-1',
      establishment: establishment(),
      spaces: [space({ status: 'inactive' })],
    });

    expect(steps.find((step) => step.id === 'space')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'schedule')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'payment')!.done).toBe(false);
  });

  it('marca horario y precio con datos reales del espacio', () => {
    expect(hasSchedule(space())).toBe(true);
    expect(
      hasSchedule(
        space({
          operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 600, closesAtMinutes: 600 }],
        }),
      ),
    ).toBe(false);
    expect(hasPrice(space())).toBe(true);
    expect(hasPrice(space({ basePriceMinor: '0' }))).toBe(false);
    expect(hasPrice(space({ basePriceMinor: null }))).toBe(false);
  });

  it('la llave se muestra solo si aplica la transferencia', () => {
    const withTransfer = buildFirstAccessChecklist({
      establishmentId: 'est-1',
      establishment: establishment(),
      spaces: [space()],
    });
    expect(withTransfer.some((step) => step.id === 'transferKey')).toBe(true);
    expect(completedCount(visibleSteps(withTransfer))).toBe(3);

    const withoutTransfer = buildFirstAccessChecklist({
      establishmentId: 'est-1',
      establishment: establishment({ transferKey: 'llave-123' }),
      spaces: [space()],
      transfersEnabled: false,
    });
    expect(
      visibleSteps(withoutTransfer).some((step) => step.id === 'transferKey'),
    ).toBe(false);
  });

  it('completa la llave con el valor real de la API', () => {
    const steps = buildFirstAccessChecklist({
      establishmentId: 'est-1',
      establishment: establishment({ transferKey: 'llave-123' }),
      spaces: [space()],
    });

    expect(steps.find((step) => step.id === 'transferKey')!.done).toBe(true);
  });

  it('lleva los pasos de la sede al editor de esa sede, no al listado', () => {
    const steps = buildFirstAccessChecklist({
      establishmentId: 'est-1',
      establishment: establishment(),
      spaces: [space()],
    });

    const editor = '/panel/establecimientos?editar=est-1#sede-est-1';
    expect(steps.find((step) => step.id === 'venue')!.href).toBe(editor);
    expect(steps.find((step) => step.id === 'transferKey')!.href).toBe(editor);
  });

  it('persiste el descarte por sede y lo puede restaurar', () => {
    expect(isFirstAccessDismissed('est-1')).toBe(false);

    dismissFirstAccess('est-1');

    expect(isFirstAccessDismissed('est-1')).toBe(true);
    expect(window.localStorage.getItem(firstAccessDismissKey('est-1'))).toBe('1');
    expect(isFirstAccessDismissed('est-2')).toBe(false);

    restoreFirstAccess('est-1');
    expect(isFirstAccessDismissed('est-1')).toBe(false);
  });
});
