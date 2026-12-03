import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', () => ({
  request,
}));

import { fetchEstablishmentCustomers } from './customers';

describe('customers API', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('lista clientes con límite en params', async () => {
    request.mockResolvedValue([]);
    await fetchEstablishmentCustomers('est-9', 50);
    expect(request).toHaveBeenCalledWith(
      '/establishments/est-9/customers',
      { params: { limit: 50 } },
    );
  });
});