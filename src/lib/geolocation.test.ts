import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  geolocationSupported,
  GeolocationError,
  requestGeolocation,
} from './geolocation';

function stubGeolocation(
  implementation: (
    success: PositionCallback,
    error: PositionErrorCallback,
  ) => void,
) {
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      geolocation: {
        getCurrentPosition: (
          success: PositionCallback,
          error?: PositionErrorCallback | null,
        ) => implementation(success, error as PositionErrorCallback),
      },
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(globalThis, 'navigator');
});

describe('requestGeolocation', () => {
  it('devuelve coordenadas cuando la persona autoriza', async () => {
    stubGeolocation((success) =>
      success({
        coords: {
          latitude: 4.65,
          longitude: -74.05,
          accuracy: 25,
        },
      } as GeolocationPosition),
    );

    await expect(requestGeolocation()).resolves.toEqual({
      latitude: 4.65,
      longitude: -74.05,
      accuracy: 25,
    });
    expect(geolocationSupported()).toBe(true);
  });

  it('traduce permiso denegado sin romper el catálogo', async () => {
    stubGeolocation((_success, error) =>
      error({ code: 1 } as GeolocationPositionError),
    );

    await expect(requestGeolocation()).rejects.toMatchObject({
      code: 'denied',
    });
  });

  it('distingue timeout y posición no disponible', async () => {
    stubGeolocation((_success, error) =>
      error({ code: 3 } as GeolocationPositionError),
    );
    await expect(requestGeolocation()).rejects.toMatchObject({
      code: 'timeout',
    });

    stubGeolocation((_success, error) =>
      error({ code: 2 } as GeolocationPositionError),
    );
    await expect(requestGeolocation()).rejects.toMatchObject({
      code: 'unavailable',
    });
  });

  it('falla con unsupported si el navegador no expone geolocation', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {},
    });

    expect(geolocationSupported()).toBe(false);
    const error = await requestGeolocation().catch((reason) => reason);
    expect(error).toBeInstanceOf(GeolocationError);
    expect(error.code).toBe('unsupported');
  });
});
