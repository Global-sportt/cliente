/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminPlan,
  fetchAdminPlan,
  fetchAdminPlanCapabilities,
  fetchAdminPlans,
} from './adminPlans';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('adminPlans', () => {
  it('lista los planes del Maestro con sus beneficios', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: [
        {
          id: 'basic',
          name: 'Básico',
          benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
        },
      ],
    }));

    const plans = await fetchAdminPlans();

    expect(transport.requests[0].url).toBe('/admin/plans');
    expect(plans).toEqual([
      {
        id: 'basic',
        name: 'Básico',
        benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
      },
    ]);
  });

  it('carga el detalle de un plan', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        id: 'premium',
        name: 'Premium',
        benefits: [{ capability: 'convocatorias.lanzar', label: 'Convocatorias' }],
      },
    }));

    await expect(fetchAdminPlan('premium')).resolves.toEqual({
      id: 'premium',
      name: 'Premium',
      benefits: [{ capability: 'convocatorias.lanzar', label: 'Convocatorias' }],
    });
    expect(transport.requests[0].url).toBe('/admin/plans/premium');
  });

  it('lee el catálogo de capacidades', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: [
        {
          code: 'eventos.gestionar',
          name: 'Eventos deportivos',
          description: 'Crear competencias',
        },
      ],
    }));

    await expect(fetchAdminPlanCapabilities()).resolves.toEqual([
      {
        code: 'eventos.gestionar',
        name: 'Eventos deportivos',
        description: 'Crear competencias',
      },
    ]);
    expect(transport.requests[0].url).toBe('/admin/plans/capabilities');
  });

  it('crea un plan con nombre y beneficios', async () => {
    transport.setHandler(() => ({
      status: 201,
      data: {
        id: 'plan-competencias',
        name: 'Plan competencias',
        benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
      },
    }));

    const created = await createAdminPlan({
      name: 'Plan competencias',
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    });

    expect(transport.requests[0].method).toBe('post');
    expect(transport.requests[0].url).toBe('/admin/plans');
    expect(created.id).toBe('plan-competencias');
  });
});
