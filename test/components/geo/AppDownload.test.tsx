/** @vitest-environment jsdom */
import { mockStubEnv, mockStubEnv2 } from './mocks/AppDownload.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppDownload } from '../../../src/components/geo/AppDownload';

beforeEach(() => {
  vi.stubEnv('VITE_APP_IOS_URL', '');
  vi.stubEnv('VITE_APP_ANDROID_URL', '');
  vi.stubEnv('VITE_APP_WEB_URL', '');
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('AppDownload', () => {
  it('sin URLs publicadas anuncia las tres plataformas como «Próximamente»', () => {
    render(<AppDownload />);

    expect(
      screen.getByRole('heading', { name: 'Descarga la app' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Próximamente')).toHaveLength(3);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('enlaza solo las plataformas con URL configurada', () => {
    vi.stubEnv('VITE_APP_IOS_URL', mockStubEnv);
    vi.stubEnv('VITE_APP_ANDROID_URL', mockStubEnv2);

    render(<AppDownload />);

    const ios = screen.getByRole('link', { name: /Descargar para iOS/ });
    const android = screen.getByRole('link', {
      name: /Descargar para Android/,
    });
    expect(ios.getAttribute('href')).toBe('https://apps.apple.com/app/id1');
    expect(android.getAttribute('target')).toBe('_blank');
    expect(screen.getAllByText('Próximamente')).toHaveLength(1);
  });

  it('acepta un id propio para el ancla de la ficha', () => {
    const { container } = render(<AppDownload id="tiendas" />);

    expect(container.querySelector('section#tiendas')).toBeTruthy();
    expect(
      container.querySelector('h2')?.getAttribute('id'),
    ).toBe('tiendas-title');
  });
});
