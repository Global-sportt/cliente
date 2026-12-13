/** Calendar dates as YYYY-MM-DD, the only shape the API accepts for a local day. */

export function dateInTimeZone(timeZone: string, instant = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function shiftDate(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function monthStart(today: string): string {
  return `${today.slice(0, 7)}-01`;
}

/**
 * Offset of an IANA zone at a given instant, in milliseconds east of UTC.
 *
 * `Intl` only reports wall-clock parts, so the trick is to read the parts of the
 * instant as if they were UTC and subtract the instant: the difference is the
 * zone offset (negative in the Americas). It is computed per instant, so DST
 * transitions are respected for the zone that has them.
 */
export function zoneOffsetMs(timeZone: string, instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const read = (type: string): number => {
    const value = parts.find((part) => part.type === type)?.value;
    return value === undefined ? 0 : Number(value);
  };

  const asUtc = Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour') % 24,
    read('minute'),
    read('second'),
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * First instant of a local calendar day (`YYYY-MM-DD`) in the venue timezone,
 * as the ISO-8601 date-time the API expects. Promotions and discount codes are
 * stored with instants, so a date the owner picks must become the venue's
 * midnight, not the browser's.
 */
export function dayStartIso(dateKey: string, timeZone: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  return new Date(guess - zoneOffsetMs(timeZone, new Date(guess))).toISOString();
}

/** Last instant of a local calendar day in the venue timezone. */
export function dayEndIso(dateKey: string, timeZone: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const guess = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
  return new Date(guess - zoneOffsetMs(timeZone, new Date(guess))).toISOString();
}

/** `YYYY-MM-DD` de un instante ISO en la zona de la sede. */
export function dayKeyFromInstant(instant: string, timeZone: string): string {
  return dateInTimeZone(timeZone, new Date(instant));
}

/** Mes calendario local (`YYYY-MM`) de una fecha de la sede. */
export function currentMonth(today: string): string {
  return today.slice(0, 7);
}

export function formatClock(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(new Date(instant));
}

export function formatSchedule(
  startsAt: string,
  endsAt: string,
  timeZone: string,
): { when: string; schedule: string } {
  const start = new Date(startsAt);
  const time = `${formatClock(startsAt, timeZone)} – ${formatClock(endsAt, timeZone)}`;
  const shortDay = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(start);
  const longDay = new Intl.DateTimeFormat('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(start);
  const titled = longDay.charAt(0).toUpperCase() + longDay.slice(1);
  return {
    when: `${shortDay}, ${time}`,
    schedule: `${titled}, ${time}`,
  };
}

export function formatDayLabel(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export function formatMonthTitle(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const label = new Intl.DateTimeFormat('es-CO', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}
