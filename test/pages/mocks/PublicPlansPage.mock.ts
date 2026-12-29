import type { PublicPlanCatalog } from '../../../src/api/subscriptions';

export const catalog: PublicPlanCatalog = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    { id: 'free', name: 'Gratuito', prices: null, benefits: [] },
    {
      id: 'basic',
      name: 'Básico',
      prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
      benefits: [
        {
          capability: 'eventos.gestionar',
          label: 'Crear competencias, inscripciones y tablas de posiciones',
        },
      ],
    },
  ],
};

export const makeBadGatewayError = () => ({ status: 502, code: 'BAD_GATEWAY' as const, message: 'Internal Server Error' });

export const makeNotFoundError = () => ({ status: 404, code: 'NOT_FOUND' as const, message: 'Not Found' });
