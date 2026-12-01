import { request } from './client';
import type { MessageResult, PublicUser } from './types';

export function fetchAdminUsers(): Promise<PublicUser[]> {
  return request<PublicUser[]>('/admin/users');
}

export function setUserPassword(
  userId: string,
  password: string,
): Promise<MessageResult> {
  return request<MessageResult>(
    `/admin/users/${encodeURIComponent(userId)}/password`,
    {
      method: 'POST',
      data: { password },
    },
  );
}
