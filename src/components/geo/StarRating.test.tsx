/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StarRating } from './StarRating';

afterEach(cleanup);

describe('StarRating', () => {
  it('pinta el promedio con el número de reseñas en la etiqueta accesible', () => {
    render(<StarRating average={4.3} count={12} />);

    const rating = screen.getByRole('img', {
      name: '4.3 de 5 estrellas, 12 reseñas',
    });
    expect(rating).toBeTruthy();
    expect(screen.getByText('4.3')).toBeTruthy();
    expect(screen.getByText('(12)')).toBeTruthy();
  });

  it('llena las estrellas en proporción al promedio', () => {
    const { container } = render(<StarRating average={4.3} count={2} />);

    const fill = container.querySelector<HTMLElement>('.geo-rating-fill');
    expect(fill?.style.width).toBe('86%');
  });

  it('en singular la etiqueta dice «reseña»', () => {
    render(<StarRating average={5} count={1} />);

    expect(
      screen.getByRole('img', { name: '5.0 de 5 estrellas, 1 reseña' }),
    ).toBeTruthy();
  });

  it('sin conteo se usa para la calificación de una sola reseña', () => {
    render(<StarRating average={4} showValue={false} />);

    expect(screen.getByRole('img', { name: '4.0 de 5 estrellas' })).toBeTruthy();
    expect(screen.queryByText('4.0')).toBeNull();
  });

  it('sin estrellas o sin reseñas no pinta nada', () => {
    const { container, rerender } = render(<StarRating average={null} count={0} />);
    expect(container.innerHTML).toBe('');

    rerender(<StarRating average={4.5} count={0} />);
    expect(container.innerHTML).toBe('');

    rerender(<StarRating average={Number.NaN} count={3} />);
    expect(container.innerHTML).toBe('');
  });
});
