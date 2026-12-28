/** @vitest-environment jsdom */
import { ratings } from './mocks/StarRating.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StarRating } from '../../../src/components/geo/StarRating';

afterEach(cleanup);

describe('StarRating', () => {
  it('pinta el promedio con el número de reseñas en la etiqueta accesible', () => {
    render(<StarRating {...ratings.summary} />);

    const rating = screen.getByRole('img', {
      name: '4.3 de 5 estrellas, 12 reseñas',
    });
    expect(rating).toBeTruthy();
    expect(screen.getByText('4.3')).toBeTruthy();
    expect(screen.getByText('(12)')).toBeTruthy();
  });

  it('llena las estrellas en proporción al promedio', () => {
    const { container } = render(<StarRating {...ratings.partial} />);

    const fill = container.querySelector<HTMLElement>('.geo-rating-fill');
    expect(fill?.style.width).toBe('86%');
  });

  it('en singular la etiqueta dice «reseña»', () => {
    render(<StarRating {...ratings.single} />);

    expect(
      screen.getByRole('img', { name: '5.0 de 5 estrellas, 1 reseña' }),
    ).toBeTruthy();
  });

  it('sin conteo se usa para la calificación de una sola reseña', () => {
    render(<StarRating {...ratings.individual} />);

    expect(screen.getByRole('img', { name: '4.0 de 5 estrellas' })).toBeTruthy();
    expect(screen.queryByText('4.0')).toBeNull();
  });

  it('sin estrellas o sin reseñas no pinta nada', () => {
    const { container, rerender } = render(<StarRating {...ratings.empty} />);
    expect(container.innerHTML).toBe('');

    rerender(<StarRating {...ratings.missingCount} />);
    expect(container.innerHTML).toBe('');

    rerender(<StarRating {...ratings.invalid} />);
    expect(container.innerHTML).toBe('');
  });
});
