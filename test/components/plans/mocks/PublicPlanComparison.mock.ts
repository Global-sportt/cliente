import type { PublicPlanOffer } from '../../../../src/api/subscriptions';

export const plans: PublicPlanOffer[] = [
  { id: 'free', name: 'Gratuito', prices: null, benefits: [] },
  {
    id: 'basic',
    name: 'Básico',
    prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
    benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
  },
  {
    id: 'premium',
    name: 'Premium',
    prices: null,
    benefits: [{ capability: 'convocatorias.lanzar', label: 'Convocatorias' }],
  },
];
