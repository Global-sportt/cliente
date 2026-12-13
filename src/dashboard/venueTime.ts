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

/** Último día calendario del mes (`YYYY-MM`), sin depender del navegador. */
export function monthEnd(month: string): string {
  const [year, value] = month.split('-').map(Number);
  if (!year || !value) return `${month}-01`;
  return new Date(Date.UTC(year, value, 0)).toISOString().slice(0, 10);
}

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
