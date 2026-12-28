/** @vitest-environment jsdom */
import { mockSrc, mockSrc2 } from './mocks/SpaceImage.mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SpaceImage } from '../../src/components/SpaceImage';

afterEach(cleanup);

describe('SpaceImage', () => {
  it('usa la URL principal cuando existe', () => {
    render(
      <SpaceImage
        src={mockSrc}
        fallback="/static/space-covers/padel.jpg"
        alt="Cancha"
      />,
    );

    expect(screen.getByAltText('Cancha').getAttribute('src')).toBe(
      'https://cdn.example/cancha.jpg',
    );
  });

  it('cae a la portada propia si la imagen principal falla', () => {
    render(
      <SpaceImage
        src={mockSrc2}
        fallback="/static/space-covers/padel.jpg"
        alt="Cancha"
      />,
    );

    fireEvent.error(screen.getByAltText('Cancha'));

    expect(screen.getByAltText('Cancha').getAttribute('src')).toBe(
      '/static/space-covers/padel.jpg',
    );
  });

  it('si también falla la portada no deja una imagen rota', () => {
    const { container } = render(
      <SpaceImage
        src={mockSrc2}
        fallback="/static/space-covers/padel.jpg"
        alt="Cancha"
      />,
    );

    fireEvent.error(screen.getByAltText('Cancha'));
    fireEvent.error(screen.getByAltText('Cancha'));

    expect(container.firstChild).toBeNull();
  });

  it('sin src usa directamente la portada', () => {
    render(
      <SpaceImage
        src={null}
        fallback="/static/space-covers/futbol.jpg"
        alt="Cancha"
      />,
    );

    expect(screen.getByAltText('Cancha').getAttribute('src')).toBe(
      '/static/space-covers/futbol.jpg',
    );
  });
});
