import { request } from './client';

export interface EstablishmentCustomer {
  id: string;
  displayName: string | null;
  email: string;
  phone?: string | null;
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
  return request<EstablishmentCustomer[]>(
    `/establishments/${encodeURIComponent(establishmentId)}/customers`,
    { params: { limit } },
  );
}
