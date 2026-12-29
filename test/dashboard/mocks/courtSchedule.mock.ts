import type { OperatingHour } from '../../../src/api/establishments';

export const hour = (
  dayOfWeek: number,
  opensAtMinutes: number,
  closesAtMinutes: number,
): OperatingHour => ({ dayOfWeek, opensAtMinutes, closesAtMinutes });

export const makeWeekFromHours = () => ([hour(1, 480, 1320), hour(0, 600, 720)]);

export const mockOpensAt = '20:00';

export const mockClosesAt = '08:00';

export const makeWeekFromHours2 = () => ([hour(1, 480, 1320), hour(2, 480, 1320)]);

export const makePrevious = () => ([
  hour(1, 480, 720),
  hour(1, 840, 1200),
  hour(2, 480, 1320),
]);

export const mockOpensAt2 = '09:00';

export const makePrevious2 = () => ([hour(1, 480, 720), hour(1, 840, 1200), hour(2, 480, 1320)]);

export const makePlanOperatingHours = () => ({ allowEmptyWeek: true });

export const mockParseImageChoice = 'https://cdn.test/cancha.jpg';

export const makeLongInput = () => ('a'.repeat(500));

export const sampleData = {
  time: '08:30',
  time2: '24:00',
  time3: '25:00',
  time4: '8:30',
  emptyText: '',
  formatClockMinutesValue: 510,
  formatClockMinutesValue2: 1440,
  hourValue: 480,
  hourValue2: 720,
  spaces: '   ',
  staticCanchaJpgRoute: '/static/cancha.jpg',
  ftpCdnTestCanchaJpg: 'ftp://cdn.test/cancha.jpg',
} as const;
