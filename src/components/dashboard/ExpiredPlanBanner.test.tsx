/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueSubscription } from '../../api/subscriptions';

const api = vi.hoisted(() => ({
  fetchVenueSubscription: vi.fn(),
}));
const perms = vi.hoisted(() => ({
  update: false,
}));

vi.mock('../../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/subscriptions')>();
  return { ...actual, fetchVenueSubscription: api.fetchVenueSubscription };
});
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'establishment:read' || (code === 'establishment:update' && perms.update),
  }),
}));

import { ExpiredPlanBanner } from './ExpiredPlanBanner';

function subscription(overrides: Partial<VenueSubscription> = {}): VenueSubscription {
  return {
    establishmentId: 'est-1',
    status: 'expired',
    planId: 'basic',
    planName: 'Básico',
    effectivePlanId: 'free',
    effectivePlanName: 'Gratuito',
    effectiveLimits: { spaces: 1, monthlyBookings: 50 },
    periodicity: 'monthly',
    priceMinor: '10000000',
    currency: 'COP',
    currentPeriod: { startsAt: '2026-11-01T05:00:00.000Z', endsAt: '2026-12-01T05:00:00.000Z' },
    nextChargeAt: null,
    autoRenew: false,
    cancelAtPeriodEnd: false,
    autoChargeConsent: { granted: false, grantedAt: null, revokedAt: null },
    pendingChange: null,
    consents: {
      storedReference: { granted: false, grantedAt: null, revokedAt: null },
      maskedCardData: { granted: false, grantedAt: null, revokedAt: null },
    },
    periods: [],
    latestCharge: null,
    ...overrides,
  };
}

function renderBanner() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ExpiredPlanBanner establishmentId="est-1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ExpiredPlanBanner', () => {
  beforeEach(() => {
    perms.update = false;
    api.fetchVenueSubscription.mockReset();
  });

  afterEach(cleanup);

  it('avisa al administrador el vencimiento y que renueva el dueño', async () => {
    api.fetchVenueSubscription.mockResolvedValue(subscription());
    renderBanner();

    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByText(/El plan de esta sede venció el 1 de diciembre de 2026/)).toBeTruthy();
    expect(screen.getByText(/El dueño puede renovar el plan/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Renovar plan' })).toBeNull();
  });

  it('deja al dueño ir a renovar', async () => {
    perms.update = true;
    api.fetchVenueSubscription.mockResolvedValue(subscription({ status: 'paused' }));
    renderBanner();

    expect(await screen.findByText(/El plan de esta sede está pausado/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Renovar plan' }).getAttribute('href')).toBe('/panel/planes');
  });

  it('no aparece con el plan activo', async () => {
    api.fetchVenueSubscription.mockResolvedValue(subscription({ status: 'active' }));
    const { container } = renderBanner();
    await vi.waitFor(() => expect(api.fetchVenueSubscription).toHaveBeenCalled());
    expect(container.querySelector('[role="status"]')).toBeNull();
  });
});
