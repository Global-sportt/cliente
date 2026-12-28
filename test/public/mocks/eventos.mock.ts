export const mockRegistrationPath = 'ev-1';

export const mockStart = '2027-01-10T12:00:00.000Z';

export const mockEnd = '2027-01-11T12:00:00.000Z';

export const makeOpen = () => ({ id: 'ev-1', registrationOpen: true, remainingSlots: 4 });

export const makeEventFilterOptions = () => (['Bogotá', 'Cali']);

export const makeEventFilterOptions2 = () => (['Cali', 'Cali']);

export const sampleData = {
  ev12: 'ev 1/2',
  zero: 0,
  eventSlotsLabelValue: 1,
  eventSlotsLabelValue2: 7,
  eventRegistrationLabelValue: 5,
  medellin: 'Medellín',
  cali: 'Cali',
  emptyText: '',
} as const;
