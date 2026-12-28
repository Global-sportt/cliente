/** @vitest-environment jsdom */
import { series } from './mocks/ReservationChart.mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ReservationChart } from '../../../src/components/dashboard/ReservationChart';

afterEach(cleanup);

describe('ReservationChart', () => {
  it('pinta la serie, el pico y cambia de periodo', () => {
    render(<ReservationChart series={series} pending={false} error={null} />);

    expect(screen.getByRole('img', { name: 'Reservas de los últimos 30 días' })).toBeTruthy();
    expect(screen.getByText('7 reservas')).toBeTruthy();
    expect(screen.getAllByText('1 dic').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: '7 días' }));
    expect(screen.getByRole('tab', { name: '7 días' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('img', { name: 'Reservas de los últimos 7 días' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: '90 días' }));
    expect(screen.getByText('Todavía no hay reservas en este periodo.')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('muestra carga y error sin pintar la gráfica', () => {
    render(<ReservationChart series={series} pending error={null} />);
    expect(screen.getByText('Cargando reservas…')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();

    cleanup();
    render(<ReservationChart series={series} pending={false} error="No disponible" />);
    expect(screen.getByText('No disponible')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
