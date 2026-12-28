import type { ChartPoint, ChartRange } from '../../../../src/dashboard/model';

const points: ChartPoint[] = [
  { label: '1 dic', value: 2 },
  { label: '2 dic', value: 7 },
  { label: '3 dic', value: 4 },
];

export const series: Record<ChartRange, ChartPoint[]> = { '7': points, '30': points, '90': [] };
