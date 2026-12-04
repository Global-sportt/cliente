import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import {
  accessErrorMessage,
  apiMessage,
  createSpace,
  fetchEstablishment,
  fetchMyEstablishments,
  fetchSpaceAvailability,
  fetchSpaces,
  updateEstablishment,
  updateSpace,
} from './establishments';
import { installTransport } from './testTransport';

describe('accessErrorMessage', () => {
  it('mapea 401 y 403 de tenant', () => {
    expect(
      accessErrorMessage(new ApiError(401, { status: 401, code: 'X', message: 'm' })),
    ).toMatch(/sesión expiró/i);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'TENANT_FORBIDDEN',
          message: 'm',
        }),
      ),
    ).toMatch(/membresía activa/);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'PERMISSION_DENIED',
          message: 'm',
        }),
      ),
    ).toMatch(/no tiene permiso/i);
  });

  it('devuelve null para otros errores', () => {
    expect(accessErrorMessage(new Error('x'))).toBeNull();
    expect(accessErrorMessage(new ApiError(500, { status: 500, code: 'X', message: 'm' }))).toBeNull();
  });
});

let transport: ReturnType<typeof installTransport>;

describe('establishments API client', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { cookie: '' });
    transport = installTransport(() => ({ status: 200, data: {} }));
  });

  afterEach(() => {
    transport.restore();
    vi.unstubAllGlobals();
  });

  it('consume el cliente Axios con params y data', async () => {
    await fetchMyEstablishments();
    expect(transport.requests.at(-1)!.url).toBe('/me/establishments');

    await fetchEstablishment('e1');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/e1');

    await fetchSpaces('e1');
    expect(transport.requests.at(-1)!.url).toBe('/establishments/e1/spaces');

    await fetchSpaceAvailability('e1', 's1', '2026-02-01');
    let request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces/s1/availability');
    expect(request.params).toEqual({ date: '2026-02-01' });

    await createSpace('e1', {
      name: 'Cancha',
      sport: 'futbol',
      slotMinutes: 60,
      bufferMinutes: 0,
      status: 'active',
    });
    request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces');
    expect(request.method).toBe('post');

    await updateSpace('e1', 's1', { name: 'Nueva' });
    request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1/spaces/s1');
    expect(request.method).toBe('patch');
    expect(request.data).toBe('{"name":"Nueva"}');
  });

  it('updateEstablishment envía el CSRF de la cookie y normaliza errores', async () => {
    document.cookie = 'reservas_csrf=csrf-update';
    await updateEstablishment('e1', { paymentReminderMessageTemplate: 'Hola {{codigo}}' });
    const request = transport.requests.at(-1)!;
    expect(request.url).toBe('/establishments/e1');
    expect(request.method).toBe('patch');
    expect(request.headers.get('X-CSRF-Token')).toBe('csrf-update');
    expect(request.data).toBe('{"paymentReminderMessageTemplate":"Hola {{codigo}}"}');

    transport.setHandler(() => ({
      status: 403,
      data: { status: 403, code: 'PERMISSION_DENIED', message: 'sin permiso' },
    }));
    await expect(
      updateEstablishment('e1', { paymentReminderMessageTemplate: 'x' }),
    ).rejects.toMatchObject({ status: 403, code: 'PERMISSION_DENIED' });

    transport.setHandler(() => ({ error: 'timeout' }));
    await expect(
      updateEstablishment('e1', { paymentReminderMessageTemplate: 'x' }),
    ).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });

    transport.setHandler(() => ({ error: 'network' }));
    await expect(
      updateEstablishment('e1', { paymentReminderMessageTemplate: 'x' }),
    ).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('apiMessage', () => {
  it('prioriza copy de acceso y luego el mensaje del servidor', () => {
    expect(
      apiMessage(new ApiError(401, { status: 401, code: 'X', message: 'raw' })),
    ).not.toBe('raw');
    expect(
      apiMessage(new ApiError(404, { status: 404, code: 'X', message: 'no existe' })),
    ).toBe('no existe');
    expect(apiMessage(new Error('fail'))).toMatch(/No pudimos completar/);
  });
});
