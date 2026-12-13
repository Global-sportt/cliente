import type { OperatingHour } from '../api/establishments';

/**
 * Weekly operating grid of a court.
 *
 * The API stores windows as `dayOfWeek` (0 = Sunday … 6 = Saturday) plus
 * minutes from midnight. The owner works with one switchable window per day,
 * Monday first, so the form stays readable. Several windows per day can still
 * be represented when they come from the API; only the first one is edited.
 */

export interface CourtDayDraft {
  /** 0 = Sunday … 6 = Saturday, same as the API. */
  dayOfWeek: number;
  enabled: boolean;
  /** `HH:MM` local time. */
  opensAt: string;
  /** `HH:MM` local time; may be `24:00`. */
  closesAt: string;
}

export const WEEKDAY_NAMES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
] as const;

/** Monday-first display order. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const DEFAULT_OPENS_AT = '08:00';
export const DEFAULT_CLOSES_AT = '22:00';

/** Matches `MAX_OPERATING_HOURS` in the API. */
export const MAX_OPERATING_HOURS = 50;

const CLOCK_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseClock(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '24:00') return 24 * 60;
  const match = CLOCK_PATTERN.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatClockMinutes(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 24 * 60) return '';
  if (minutes === 24 * 60) return '24:00';
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  const rest = String(minutes % 60).padStart(2, '0');
  return `${hours}:${rest}`;
}

export function defaultCourtWeek(): CourtDayDraft[] {
  return WEEK_ORDER.map((dayOfWeek) => ({
    dayOfWeek,
    enabled: dayOfWeek !== 0,
    opensAt: DEFAULT_OPENS_AT,
    closesAt: DEFAULT_CLOSES_AT,
  }));
}

export function weekFromHours(hours: readonly OperatingHour[]): CourtDayDraft[] {
  return WEEK_ORDER.map((dayOfWeek) => {
    const windows = hours
      .filter((hour) => hour.dayOfWeek === dayOfWeek)
      .sort((left, right) => left.opensAtMinutes - right.opensAtMinutes);
    const first = windows[0];
    if (!first) {
      return {
        dayOfWeek,
        enabled: false,
        opensAt: DEFAULT_OPENS_AT,
        closesAt: DEFAULT_CLOSES_AT,
      };
    }
    return {
      dayOfWeek,
      enabled: true,
      opensAt: formatClockMinutes(first.opensAtMinutes),
      closesAt: formatClockMinutes(first.closesAtMinutes),
    };
  });
}

export function buildOperatingHours(week: readonly CourtDayDraft[]): {
  errors: Record<string, string>;
  hours: OperatingHour[];
} {
  const errors: Record<string, string> = {};
  const hours: OperatingHour[] = [];

  for (const day of week) {
    if (!day.enabled) continue;
    const name = WEEKDAY_NAMES[day.dayOfWeek] ?? `día ${day.dayOfWeek}`;
    const opensAt = parseClock(day.opensAt);
    const closesAt = parseClock(day.closesAt);

    if (opensAt === null) {
      errors[`day-${day.dayOfWeek}`] = `Indica una hora de apertura válida para ${name}.`;
      continue;
    }
    if (closesAt === null) {
      errors[`day-${day.dayOfWeek}`] = `Indica una hora de cierre válida para ${name}.`;
      continue;
    }
    if (closesAt <= opensAt) {
      errors[`day-${day.dayOfWeek}`] =
        `El cierre del ${name} debe ser posterior a la apertura.`;
      continue;
    }
    hours.push({
      dayOfWeek: day.dayOfWeek,
      opensAtMinutes: opensAt,
      closesAtMinutes: closesAt,
    });
  }

  if (hours.length === 0 && Object.keys(errors).length === 0) {
    errors.week = 'Activa al menos un día para que la cancha tenga disponibilidad.';
  }
  if (hours.length > MAX_OPERATING_HOURS) {
    errors.week = `La grilla admite como máximo ${MAX_OPERATING_HOURS} franjas.`;
  }

  return { errors, hours };
}

/** Stable signature so the form only saves the grid when it changed. */
export function weekSignature(week: readonly CourtDayDraft[]): string {
  const { hours } = buildOperatingHours(week);
  return hours
    .map(
      (hour) =>
        `${hour.dayOfWeek}:${hour.opensAtMinutes}-${hour.closesAtMinutes}`,
    )
    .join('|');
}

export function hoursSignature(hours: readonly OperatingHour[]): string {
  return [...hours]
    .sort(
      (left, right) =>
        left.dayOfWeek - right.dayOfWeek ||
        left.opensAtMinutes - right.opensAtMinutes,
    )
    .map(
      (hour) =>
        `${hour.dayOfWeek}:${hour.opensAtMinutes}-${hour.closesAtMinutes}`,
    )
    .join('|');
}

export interface OperatingHoursPlan {
  errors: Record<string, string>;
  hours: OperatingHour[];
  /** `true` solo si la grilla del borrador difiere de la que ya tenía la cancha. */
  changed: boolean;
}

/**
 * Une la grilla editada con las ventanas que la cancha ya tenía.
 *
 * El formulario edita solo la primera ventana de cada día; las demás no se
 * muestran. Reemplazar la grilla completa con lo visible borraba las ventanas
 * que el dueño no tocó (por ejemplo, dos turnos el mismo día). Aquí los días
 * sin cambios conservan todas sus ventanas, y un día editado conserva las
 * adicionales y solo reemplaza la primera. Apagar un día sí quita sus ventanas.
 */
export function planOperatingHours(
  week: readonly CourtDayDraft[],
  previous: readonly OperatingHour[],
  options: { allowEmptyWeek?: boolean } = {},
): OperatingHoursPlan {
  const draft = buildOperatingHours(week);
  const errors = { ...draft.errors };
  const previousByDay = new Map<number, OperatingHour[]>();
  for (const hour of previous) {
    const windows = previousByDay.get(hour.dayOfWeek) ?? [];
    windows.push(hour);
    previousByDay.set(hour.dayOfWeek, windows);
  }

  let changed = false;
  const hours: OperatingHour[] = [];

  for (const day of week) {
    const windows = (previousByDay.get(day.dayOfWeek) ?? [])
      .slice()
      .sort((left, right) => left.opensAtMinutes - right.opensAtMinutes);
    previousByDay.delete(day.dayOfWeek);
    const draftHour =
      draft.hours.find((hour) => hour.dayOfWeek === day.dayOfWeek) ?? null;
    const first = windows[0] ?? null;
    const sameFirst =
      first === null
        ? draftHour === null
        : draftHour !== null &&
          first.opensAtMinutes === draftHour.opensAtMinutes &&
          first.closesAtMinutes === draftHour.closesAtMinutes;

    if (sameFirst) {
      hours.push(...windows);
      continue;
    }

    changed = true;
    // Apagar el día quita sus ventanas; editarlo reemplaza solo la primera.
    if (!draftHour) continue;
    hours.push(draftHour, ...windows.slice(1));
  }

  // Un día que llegara fuera de la grilla visible se conserva intacto.
  for (const windows of previousByDay.values()) hours.push(...windows);

  hours.sort(
    (left, right) =>
      left.dayOfWeek - right.dayOfWeek ||
      left.opensAtMinutes - right.opensAtMinutes,
  );

  if (hours.length > MAX_OPERATING_HOURS) {
    errors.week = `La grilla admite como máximo ${MAX_OPERATING_HOURS} franjas.`;
  }

  // Una cancha existente sin horarios debe poder editarse (nombre, precio,
  // estado) sin obligar al dueño a inventarle una grilla.
  if (
    options.allowEmptyWeek &&
    hours.length === 0 &&
    previous.length === 0 &&
    errors.week
  ) {
    delete errors.week;
  }

  return { errors, hours, changed };
}

export type CourtImageChoice =
  | { kind: 'default' }
  | { kind: 'custom'; url: string };

/**
 * The API only accepts `presentationImageUrl` on PATCH, not on create, so the
 * form treats the photo as an optional second step. An empty value keeps the
 * default cover the panel renders for the sport.
 */
export function parseImageChoice(value: string): {
  error: string | null;
  choice: CourtImageChoice;
} {
  const url = value.trim();
  if (!url) return { error: null, choice: { kind: 'default' } };
  if (url.length > 500) {
    return {
      error: 'La URL de la foto no puede superar 500 caracteres.',
      choice: { kind: 'default' },
    };
  }
  if (!/^(https?:\/\/|\/)\S+$/i.test(url)) {
    return {
      error: 'Usa una URL http(s) o una ruta que empiece con /.',
      choice: { kind: 'default' },
    };
  }
  return { error: null, choice: { kind: 'custom', url } };
}
