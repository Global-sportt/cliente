import { useQuery } from '@tanstack/react-query';
import { fetchAdminUsers } from '../api/adminUsers';
import { ApiError, shouldRetry } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

export function useMasterAccess() {
  const { status } = useAuth();
  const query = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: fetchAdminUsers,
    enabled: status === 'authenticated',
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 403) && shouldRetry(failureCount, error),
  });

  return {
    isMaster: query.isSuccess,
    checking: status === 'authenticated' && query.isPending,
    users: query.data ?? [],
    error: query.error,
    denied: query.error instanceof ApiError && query.error.status === 403,
  };
}
