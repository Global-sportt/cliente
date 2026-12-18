/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlanOffer } from '../../api/subscriptions';
import { PlanComparison } from './PlanComparison';

const plans: PlanOffer[] = [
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

afterEach(cleanup);

describe('PlanComparison', () => {
  it('muestra precio, límites y prestaciones del catálogo', () => {
    render(<PlanComparison plans={plans} currentPlanId="basic" />);

    const basic = screen.getByRole('heading', { name: 'Básico' }).closest('.plan-card') as HTMLElement;
    expect(within(basic).getByText('$ 49.900 / mes')).toBeTruthy();
    expect(within(basic).getByText('3 canchas')).toBeTruthy();
    expect(within(basic).getByText('Competencias')).toBeTruthy();
    expect(within(basic).getByText('Plan actual')).toBeTruthy();
  });

  it('indica cuando el plan no trae prestaciones', () => {
    render(<PlanComparison plans={[plans[0]]} />);

    expect(screen.getByText('Sin prestaciones adicionales.')).toBeTruthy();
  });
});
