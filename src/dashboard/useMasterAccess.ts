import { useQuery } from '@tanstack/react-query';
import { fetchAdminUsers } from '../api/adminUsers';
import { ApiError, shouldRetry } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { routesPreviewOpen } from '../auth/routePreview';

export function useMasterAccess(enabled = true) {
  const { status } = useAuth();
  const preview = routesPreviewOpen() && status === 'authenticated';
  const query = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: fetchAdminUsers,
    enabled: enabled && status === 'authenticated' && !preview,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 403) && shouldRetry(failureCount, error),
  });

  if (preview) {
    return {
      isMaster: true,
      checking: false,
      users: [],
      error: null,
      denied: false,
      refetch: query.refetch,
    };
  }

  return {
    isMaster: query.isSuccess,
    checking: enabled && status === 'authenticated' &&
      (query.isPending || (query.isError && query.isFetching)),
    users: query.data ?? [],
    error: query.error,
    denied: query.error instanceof ApiError && query.error.status === 403,
    refetch: query.refetch,
  };
}
