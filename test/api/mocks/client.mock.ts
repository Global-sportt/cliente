export const makePermissionDeniedError = () => ({
  status: 403,
  code: "PERMISSION_DENIED" as const,
  message: "Sin permiso",
});

export const makeCases = () => ([
  ["ETIMEDOUT", "TIMEOUT"],
  ["ECONNABORTED", "TIMEOUT"],
  ["ERR_NETWORK", "NETWORK_ERROR"],
]);

export const makeXError = () => ({ status: 422, code: "X" as const, message: "m" });

export const makeCases2 = () => (["NETWORK_ERROR", "TIMEOUT"]);

export const makeServiceUnavailableError = () => ({
  status: 503,
  code: "SERVICE_UNAVAILABLE" as const,
  message: "Servicio no disponible",
});

export const sampleData = {
  meRoute: "/me",
  zero: 0,
  shouldRetryValue: 1,
  message: "Error temporal",
  reservasCsrf: "reservas_csrf",
  missing: "missing",
} as const;
