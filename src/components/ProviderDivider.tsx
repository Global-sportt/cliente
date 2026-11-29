import { useQuery } from '@tanstack/react-query';
import { getAuthProviders } from '../api/client';

export function ProviderDivider({ label = 'o con tu correo' }: { label?: string }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['auth-providers'],
    queryFn: getAuthProviders,
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });

  if (isPending || (!isError && !data?.google)) return null;

  return (
    <div className={`divider${label === 'o' ? ' divider-orb' : ''}`}>
      <span>{label}</span>
    </div>
  );
}
