export const makeEventDurationMinutes = () => ({ startsAt: '08:15', endsAt: '09:45' });

export const makeEventDurationMinutes2 = () => ({ startsAt: '09:00', endsAt: '10:30' });

export const makeEventDurationMinutes3 = () => ({ startsAt: '22:00', endsAt: '01:00' });

export const makeEventDurationMinutes4 = () => ({ startsAt: '09:00', endsAt: '09:00' });

export const makeEventDurationMinutes5 = () => ({ startsAt: '', endsAt: '09:00' });

export const makeEventDurationLabel = () => ({ startsAt: '18:30', endsAt: '20:00' });

export const makeEventDurationLabel2 = () => ({ startsAt: '20:00', endsAt: '18:30' });

export const sampleData = {
  time: '08:15',
  time2: '00:00',
  time3: '23:59',
  time4: '24:00',
  time5: '8:15',
  emptyText: '',
  formatEventDurationValue: 90,
  formatEventDurationValue2: 60,
  formatEventDurationValue3: 45,
  formatEventDurationValue4: 120,
  zero: 0,
} as const;
