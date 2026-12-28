import type { PlanOffer } from '../../../../src/api/subscriptions';

export const plans: PlanOffer[] = [
  {
    id: 'free',
    name: 'Gratuito',
    tier: 0,
    prices: null,
    limits: { spaces: 1, monthlyBookings: 50 },
    benefits: [],
  },
  {
    id: 'basic',
    name: 'Básico',
    tier: 1,
    prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
    limits: { spaces: 3, monthlyBookings: 500 },
    benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
  },
];

export const mockCurrentPlanId = "basic";
