/** @vitest-environment jsdom */
import { plans, mockCurrentPlanId } from './mocks/PlanComparison.mock';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { PlanComparison } from '../../../src/components/plans/PlanComparison';

afterEach(cleanup);

describe('PlanComparison', () => {
  it('muestra precio, límites y prestaciones del catálogo', () => {
    render(<PlanComparison plans={plans} currentPlanId={mockCurrentPlanId} />);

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
