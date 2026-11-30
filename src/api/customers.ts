import { request } from './client';

export interface EstablishmentCustomer {
  id: string;
  displayName: string | null;
  email: string;
  bookingsCount: number;
  lastBookingAt: string;
}

export const customerKeys = {
  list: (establishmentId: string) =>
    ['customers', establishmentId] as const,
};

export function fetchEstablishmentCustomers(
  establishmentId: string,
  limit = 100,
): Promise<EstablishmentCustomer[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  return request<EstablishmentCustomer[]>(
    `/establishments/${encodeURIComponent(establishmentId)}/customers?${params.toString()}`,
  );
}
