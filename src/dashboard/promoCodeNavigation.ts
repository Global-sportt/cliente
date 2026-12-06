export type PromoCodeAssignClient = {
  id: string;
  name: string;
  email: string;
};

export type PromoCodeNavigationState = {
  assignClient?: PromoCodeAssignClient;
};

export function promoCodeUrlForClient(clientId: string): string {
  const params = new URLSearchParams({ clientId });
  return `/panel/codigos?${params.toString()}`;
}