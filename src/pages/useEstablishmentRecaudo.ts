import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { shouldRetry } from '../api/client';
import { establishmentKeys, fetchEstablishment } from '../api/establishments';
import {
  buildRecaudoView,
  fetchPaymentsRecaudo,
  paymentKeys,
  type ListPaymentsQuery,
} from '../api/payments';
import { dateInTimeZone, monthStart } from '../dashboard/venueTime';

export interface RecaudoPagination {
  limit: number;
  cursor?: string;
}

export function useEstablishmentRecaudo(
  establishmentId: string,
  range: { from: string; to: string } | null,
  filters: Omit<ListPaymentsQuery, 'from' | 'to' | 'limit' | 'cursor'> = {},
  pagination?: RecaudoPagination,
) {
  const establishmentQuery = useQuery({
    queryKey: establishmentKeys.detail(establishmentId),
    queryFn: () => fetchEstablishment(establishmentId),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const establishmentTimeZone =
    establishmentQuery.data?.timezone ?? 'America/Bogota';
  const defaultFrom = monthStart(dateInTimeZone(establishmentTimeZone));
  const defaultTo = dateInTimeZone(establishmentTimeZone);

  const from = range?.from ?? defaultFrom;
  const to = range?.to ?? defaultTo;
  const rangeInvalid = from > to;

  const periodQuery: ListPaymentsQuery = {
    from,
    to,
    ...filters,
    limit: pagination?.limit,
    cursor: pagination?.cursor,
  };

  const recaudoQuery = useQuery({
    queryKey: paymentKeys.recaudo(establishmentId, periodQuery),
    queryFn: () => fetchPaymentsRecaudo(establishmentId, periodQuery),
    enabled: Boolean(establishmentId) && !rangeInvalid,
    retry: shouldRetry,
    placeholderData: (previous, previousQuery) => {
      if (!previous || !previousQuery) return undefined;
      const prevEstablishmentId = previousQuery.queryKey[2];
      if (prevEstablishmentId !== establishmentId) return undefined;
      const prevQuery = previousQuery.queryKey[3] as ListPaymentsQuery;
      if (
        prevQuery.from !== periodQuery.from ||
        prevQuery.to !== periodQuery.to ||
        prevQuery.status !== periodQuery.status ||
        prevQuery.paymentMethod !== periodQuery.paymentMethod ||
        prevQuery.spaceId !== periodQuery.spaceId
      ) {
        return undefined;
      }
      if (prevQuery.cursor !== periodQuery.cursor) return undefined;
      return previous;
    },
  });

  const view = useMemo(
    () =>
      buildRecaudoView(recaudoQuery.data, {
        from,
        to,
        timezone: establishmentTimeZone,
        currency: establishmentQuery.data?.currency ?? 'COP',
      }),
    [recaudoQuery.data, from, to, establishmentTimeZone, establishmentQuery.data?.currency],
  );

  const isInitialPending =
    Boolean(establishmentId) && establishmentQuery.isPending;

  const isRecaudoLoading =
    Boolean(establishmentId) &&
    !rangeInvalid &&
    recaudoQuery.isPending &&
    recaudoQuery.data === undefined;

  const isRecaudoFetching =
    Boolean(establishmentId) &&
    !rangeInvalid &&
    recaudoQuery.isFetching &&
    recaudoQuery.data !== undefined;

  const isRecaudoPlaceholder =
    Boolean(establishmentId) &&
    !rangeInvalid &&
    recaudoQuery.isPlaceholderData;

  return {
    establishmentQuery,
    recaudoQuery,
    view,
    periodQuery,
    from,
    to,
    rangeInvalid,
    isInitialPending,
    isRecaudoLoading,
    isRecaudoFetching,
    isRecaudoPlaceholder,
    error: establishmentQuery.error ?? recaudoQuery.error,
    refetch: async () => {
      await establishmentQuery.refetch();
      await recaudoQuery.refetch();
    },
  };
}