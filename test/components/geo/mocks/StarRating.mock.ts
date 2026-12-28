export const ratings = {
  summary: { average: 4.3, count: 12 },
  partial: { average: 4.3, count: 2 },
  single: { average: 5, count: 1 },
  individual: { average: 4, showValue: false },
  empty: { average: null, count: 0 },
  missingCount: { average: 4.5, count: 0 },
  invalid: { average: Number.NaN, count: 3 },
} as const;
