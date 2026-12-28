import { makeTimeZone, makeTimeZone2 } from './mocks/localTimeZone.mock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { localTimeZone } from '../../src/lib/localTimeZone';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('localTimeZone', () => {
  it('devuelve la zona que informa el navegador', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => (makeTimeZone()),
    } as unknown as Intl.DateTimeFormat);

    expect(localTimeZone()).toBe('America/Bogota');
  });

  it('recorta espacios y cae a UTC cuando la zona viene vacía', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => (makeTimeZone2()),
    } as unknown as Intl.DateTimeFormat);

    expect(localTimeZone()).toBe('UTC');
  });

  it('cae a UTC cuando el entorno no puede resolver la zona', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('sin Intl');
    });

    expect(localTimeZone()).toBe('UTC');
  });
});
