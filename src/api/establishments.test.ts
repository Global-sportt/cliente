import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./client')>();
  return { ...actual, request };
});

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

describe('establishments API client', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('consume el cliente Axios con params y data', async () => {
    request.mockResolvedValue({});
    await fetchMyEstablishments();
    expect(request).toHaveBeenCalledWith('/me/establishments');

    await fetchEstablishment('e1');
    expect(request).toHaveBeenCalledWith('/establishments/e1');

    await fetchSpaces('e1');
    expect(request).toHaveBeenCalledWith('/establishments/e1/spaces');

    await fetchSpaceAvailability('e1', 's1', '2026-02-01');
    expect(request).toHaveBeenCalledWith(
      '/establishments/e1/spaces/s1/availability',
      { params: { date: '2026-02-01' } },
    );

    await createSpace('e1', {
      name: 'Cancha',
      sport: 'futbol',
      slotMinutes: 60,
      bufferMinutes: 0,
      status: 'active',
    });
    expect(request).toHaveBeenCalledWith(
      '/establishments/e1/spaces',
      expect.objectContaining({ method: 'POST' }),
    );

    await updateSpace('e1', 's1', { name: 'Nueva' });
    expect(request).toHaveBeenCalledWith(
      '/establishments/e1/spaces/s1',
      expect.objectContaining({ method: 'PATCH', data: { name: 'Nueva' } }),
    );

    await updateEstablishment('e1', { paymentReminderMessageTemplate: 'Hola {{codigo}}' });
    expect(request).toHaveBeenCalledWith(
      '/establishments/e1',
      expect.objectContaining({
        method: 'PATCH',
        data: { paymentReminderMessageTemplate: 'Hola {{codigo}}' },
      }),
    );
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