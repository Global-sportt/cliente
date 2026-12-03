import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import { fetchAdminUsers, setUserPassword } from './adminUsers';

describe('adminUsers API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('lista usuarios admin', async () => {
    request.mockResolvedValue([{ id: 'u1' }]);
    await expect(fetchAdminUsers()).resolves.toEqual([{ id: 'u1' }]);
    expect(request).toHaveBeenCalledWith('/admin/users');
  });

  it('restablece contraseña vía POST', async () => {
    request.mockResolvedValue({ message: 'ok' });
    await expect(setUserPassword('user-1', 'secret')).resolves.toEqual({
      message: 'ok',
    });
    expect(request).toHaveBeenCalledWith(
      '/admin/users/user-1/password',
      expect.objectContaining({
        method: 'POST',
        data: { password: 'secret' },
      }),
    );
  });
});