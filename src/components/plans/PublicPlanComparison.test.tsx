/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { PublicPlanOffer } from '../../api/subscriptions';
import { PublicPlanComparison } from './PublicPlanComparison';

const plans: PublicPlanOffer[] = [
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

function renderList(items: readonly PublicPlanOffer[] = plans) {
  render(
    <MemoryRouter>
      <PublicPlanComparison plans={items} />
    </MemoryRouter>,
  );
}

describe('PublicPlanComparison', () => {
  afterEach(cleanup);

  it('muestra precio por periodicidad y prestaciones de la API', () => {
    renderList();

    expect(screen.getByRole('heading', { name: 'Básico' })).toBeTruthy();
    expect(screen.getByText('$ 49.900 / mes')).toBeTruthy();
    expect(screen.getByText('$ 134.730 / trimestre')).toBeTruthy();
    expect(screen.getByText('$ 479.040 / año')).toBeTruthy();
    expect(screen.getByText('Competencias')).toBeTruthy();
  });

  it('marca el plan Free como gratis y sin cobro', () => {
    renderList();

    const free = screen.getByRole('heading', { name: 'Gratuito' }).closest('.plan-card') as HTMLElement;
    expect(within(free).getByText('Gratis')).toBeTruthy();
    expect(within(free).getByText('Sin cobro')).toBeTruthy();
  });

  it('no inventa límites numéricos ni precios cuando la API no los envía', () => {
    renderList([plans[2]]);

    const premium = screen.getByRole('heading', { name: 'Premium' }).closest('.plan-card') as HTMLElement;
    // `prices: null` en un plan que no es Free: el cliente no calcula importes.
    expect(within(premium).getByText('Gratis')).toBeTruthy();
    expect(within(premium).queryByText(/canchas/)).toBeNull();
    expect(within(premium).queryByText(/reservas al mes/)).toBeNull();
  });

  it('cada tarjeta lleva al alta de establecimiento', () => {
    renderList();

    const links = screen.getAllByRole('link', { name: 'Crear mi establecimiento' });
    expect(links).toHaveLength(plans.length);
    for (const link of links) {
      expect(link.getAttribute('href')).toBe('/crear-establecimiento');
    }
  });

  it('sin planes publica el aviso en vez de una lista vacía', () => {
    renderList([]);

    expect(screen.getByText(/todavía no publica el catálogo/)).toBeTruthy();
  });
});
