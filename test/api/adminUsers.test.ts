import { sampleData, makeRequestResponse, makeRequestResponse2, mockUserId } from './mocks/adminUsers.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('../../src/api/client', () => ({
  request,
}));

import { fetchAdminUsers, setUserPassword } from '../../src/api/adminUsers';

describe('adminUsers API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('lista usuarios admin', async () => {
    request.mockResolvedValue(makeRequestResponse());
    await expect(fetchAdminUsers()).resolves.toEqual([{ id: 'u1' }]);
    expect(request).toHaveBeenCalledWith('/admin/users');
  });

  it('restablece contraseña vía POST', async () => {
    request.mockResolvedValue(makeRequestResponse2());
    await expect(setUserPassword(mockUserId, sampleData.secret)).resolves.toEqual({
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