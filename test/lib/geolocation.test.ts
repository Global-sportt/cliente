import {
  mockDeleteProperty,
  makeCoords,
  makeCode,
  makeCode2,
  makeCode3,
  makeDefineProperty,
} from './mocks/geolocation.mock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  geolocationSupported,
  GeolocationError,
  requestGeolocation,
} from '../../src/lib/geolocation';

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
  Reflect.deleteProperty(globalThis, mockDeleteProperty);
});

describe('requestGeolocation', () => {
  it('devuelve coordenadas cuando la persona autoriza', async () => {
    stubGeolocation((success) =>
      success(makeCoords() as GeolocationPosition),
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
      error(makeCode() as GeolocationPositionError),
    );

    await expect(requestGeolocation()).rejects.toMatchObject({
      code: 'denied',
    });
  });

  it('distingue timeout y posición no disponible', async () => {
    stubGeolocation((_success, error) =>
      error(makeCode2() as GeolocationPositionError),
    );
    await expect(requestGeolocation()).rejects.toMatchObject({
      code: 'timeout',
    });

    stubGeolocation((_success, error) =>
      error(makeCode3() as GeolocationPositionError),
    );
    await expect(requestGeolocation()).rejects.toMatchObject({
      code: 'unavailable',
    });
  });

  it('falla con unsupported si el navegador no expone geolocation', async () => {
    Object.defineProperty(globalThis, 'navigator', makeDefineProperty());

    expect(geolocationSupported()).toBe(false);
    const error = await requestGeolocation().catch((reason) => reason);
    expect(error).toBeInstanceOf(GeolocationError);
    expect(error.code).toBe('unsupported');
  });
});
