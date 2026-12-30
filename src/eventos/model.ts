import { currencyExponent as currencyDecimals } from '../lib/money';
import type {
  Competition,
  CompetitionInput,
  CompetitionStatus,
  CompetitionVisibility,
  MatchStatus,
  RegistrationStatus,
  ScheduleConflict,
  Sport,
} from '../api/eventos';
import { zoneOffsetMs } from '../dashboard/venueTime';

/**
 * Reglas de presentación y validación del bloque de eventos.
 *
 * Todo lo que decide cómo se ve o qué se envía vive aquí, sin React, para
 * poder probarlo: la API es la única fuente de verdad de permisos, capacidad y
 * cobros; este módulo solo traduce formularios.
 */

export type EventType = 'torneo' | 'partido';

export interface SportPreset {
  modality: 'teams' | 'individual';
  matchDurationMinutes: number;
  tiebreaks: string[];
  phases: string[];
  score: 'goals' | 'sets';
}

const FUTBOL: SportPreset = {
  modality: 'teams',
  matchDurationMinutes: 90,
  tiebreaks: ['puntos', 'goles_favor', 'goles_contra', 'tarjetas'],
  phases: ['grupos', 'semifinal', 'final'],
  score: 'goals',
};

const RACKET: SportPreset = {
  modality: 'individual',
  matchDurationMinutes: 60,
  tiebreaks: ['puntos', 'sets_favor', 'sets_contra', 'juegos_favor'],
  phases: ['grupos', 'semifinal', 'final'],
  score: 'sets',
};

const GENERIC: SportPreset = {
  modality: 'teams',
  matchDurationMinutes: 60,
  tiebreaks: ['puntos'],
  phases: ['grupos', 'final'],
  score: 'goals',
};

/** Preset por código de deporte; un deporte nuevo cae en el genérico. */
export function sportPreset(code: string | undefined): SportPreset {
  switch ((code ?? '').toLowerCase()) {
    case 'futbol':
    case 'fútbol':
      return FUTBOL;
    case 'padel':
    case 'pádel':
    case 'tenis':
      return RACKET;
    default:
      return GENERIC;
  }
}

export const STATUS_LABEL: Record<CompetitionStatus, string> = {
  draft: 'Borrador',
  published: 'Publicada',
  in_progress: 'En juego',
  finished: 'Terminada',
  cancelled: 'Cancelada',
};

export const STATUS_BADGE: Record<CompetitionStatus, string> = {
  draft: 'badge-muted',
  published: 'badge-ok',
  in_progress: 'badge-warn',
  finished: 'badge-muted',
  cancelled: 'badge-muted',
};

export const MODALITY_LABEL: Record<'teams' | 'individual', string> = {
  teams: 'Por equipos',
  individual: 'Individual',
};

export const VISIBILITY_LABEL: Record<CompetitionVisibility, string> = {
  public: 'Pública',
  private: 'Privada',
};

export const REGISTRATION_LABEL: Record<RegistrationStatus, string> = {
  pending_payment: 'Pendiente de pago',
  confirmed: 'Confirmada',
  rejected: 'Rechazada',
  cancelled: 'Cancelada',
};

export const REGISTRATION_BADGE: Record<RegistrationStatus, string> = {
  pending_payment: 'badge-warn',
  confirmed: 'badge-ok',
  rejected: 'badge-warn',
  cancelled: 'badge-muted',
};

export const MATCH_LABEL: Record<MatchStatus, string> = {
  scheduled: 'Programado',
  played: 'Jugado',
  cancelled: 'Cancelado',
};

export const PAYMENT_LABEL: Record<string, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
};

/** Monedas sin decimales: el importe mínimo es la unidad entera. */
export { currencyExponent as currencyDecimals } from '../lib/money';

/** Importe mínimo de la API → texto con separadores, sin símbolo de moneda. */
export function formatEventFee(amountMinor: string | number, currency: string): string {
  const decimals = currencyDecimals(currency);
  const raw = Number(amountMinor);
  if (!Number.isFinite(raw)) return '—';
  const major = decimals === 0 ? raw : raw / 10 ** decimals;
  return new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(major);
}

/** Texto del formulario (unidades mayores) → unidades mínimas enteras. */
export function parseFeeToMinor(
  value: string,
  currency: string,
): { minor: number } | { error: string } {
  const trimmed = value.trim().replace(/\s/g, '');
  if (!trimmed) return { minor: 0 };
  const decimals = currencyDecimals(currency);
  if (decimals === 0) {
    // En monedas sin decimales el punto o la coma solo separan miles: se exige
    // el agrupamiento completo para no convertir «12.5» en 125 en silencio.
    if (!/^\d+$|^\d{1,3}([.,]\d{3})+$/.test(trimmed)) {
      return { error: 'El costo debe ser un entero en pesos, sin decimales.' };
    }
    const digits = trimmed.replace(/[.,]/g, '');
    const minor = Number(digits);
    return Number.isSafeInteger(minor)
      ? { minor }
      : { error: 'El costo no es un monto válido.' };
  }
  const normalized = trimmed.replace(',', '.');
  if (!new RegExp('^\\d+(\\.\\d{1,' + decimals + '})?$').test(normalized)) {
    return { error: decimals === 2 ? 'El costo admite como máximo dos decimales.' : `El costo admite como máximo ${decimals} decimales.` };
  }
  // Aritmética entera: `Number` redondea los importes que superan 2^53.
  const [whole, fraction = ''] = normalized.split('.');
  const minor = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { error: 'El costo no es un monto válido.' };
  }
  return { minor: Number(minor) };
}

export function feeToFormValue(amountMinor: string, currency: string): string {
  const decimals = currencyDecimals(currency);
  if (decimals === 0) return amountMinor;
  const value = Number(amountMinor);
  if (!Number.isFinite(value)) return '';
  return (value / 10 ** decimals).toFixed(decimals);
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatEventMoment(iso: string | null, timeZone?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    const formatter = timeZone
      ? new Intl.DateTimeFormat('es-CO', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone,
        })
      : DATE_FORMAT;
    return formatter.format(date);
  } catch {
    return DATE_FORMAT.format(date);
  }
}

/**
 * Valor de `<input type="datetime-local">` → ISO, o undefined si está vacío.
 *
 * Con `timeZone` (la de la sede) la hora escrita se interpreta en el reloj de
 * la sede; sin ella se mantiene el respaldo del navegador para los helpers
 * genéricos que aún no conocen una sede.
 */
export function localInputToIso(
  value: string,
  timeZone?: string | null,
): string | undefined {
  if (!value.trim()) return undefined;
  if (timeZone) {
    const wall = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
    if (wall) {
      const date = `${wall[1]}-${wall[2]}-${wall[3]}`;
      const time = `${wall[4]}:${wall[5]}`;
      const instant = wallClockInstant(date, time, timeZone);
      if (!instant) return undefined;
      // Un salto de horario de verano borra horas del reloj de la sede: 02:30
      // no existe y el cálculo la movería a otra hora sin avisar. Se rechaza
      // aquí para que el formulario pida otra en vez de guardar un instante
      // que la persona no escribió.
      return isoToLocalInput(instant.toISOString(), timeZone) === `${date}T${time}`
        ? instant.toISOString()
        : undefined;
    }
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/**
 * `true` cuando el valor escrito es una hora válida del calendario que el
 * cambio de horario de verano borra en esa zona (02:30 en un salto de
 * primavera). Sirve para explicar el rechazo en vez de decir «no es válida».
 */
export function localInputSkippedByDst(
  value: string,
  timeZone?: string | null,
): boolean {
  if (!timeZone) return false;
  const wall = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value ?? '');
  if (!wall) return false;
  const date = `${wall[1]}-${wall[2]}-${wall[3]}`;
  const time = `${wall[4]}:${wall[5]}`;
  const instant = wallClockInstant(date, time, timeZone);
  if (!instant) return false;
  return isoToLocalInput(instant.toISOString(), timeZone) !== `${date}T${time}`;
}

/** ISO → valor de `<input type="datetime-local">` en la zona indicada. */
export function isoToLocalInput(iso: string | null | undefined, timeZone?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).formatToParts(date);
      const value = (type: string): string =>
        parts.find((part) => part.type === type)?.value ?? '';
      return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`;
    } catch {
      // Zona inválida: cae a la del navegador en vez de romper el formulario.
    }
  }
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export interface CompetitionFormValues {
  name: string;
  sportId: string;
  sportCode: string;
  type: EventType;
  modality: 'teams' | 'individual';
  status: CompetitionStatus;
  visibility: CompetitionVisibility;
  currency: string;
  /** Costo en unidades mayores, como lo escribe la persona. */
  fee: string;
  tiebreaks: string[];
  duration: string;
  /** Fases separadas por coma. */
  phases: string;
  prize: string;
  rules: string;
  registrationClosesAt: string;
  startsAt: string;
  endsAt: string;
}

export interface CompetitionFormErrors {
  name?: string;
  sportId?: string;
  fee?: string;
  duration?: string;
  phases?: string;
  dates?: string;
}

export function competitionFormDefaults(input: {
  sports: Sport[];
  sportId?: string;
  currency: string;
  type?: EventType;
}): CompetitionFormValues {
  const sport = input.sports.find((item) => item.id === input.sportId) ?? input.sports[0];
  const preset = sportPreset(sport?.code);
  const type = input.type ?? 'torneo';
  return {
    name: '',
    sportId: sport?.id ?? '',
    sportCode: sport?.code ?? '',
    type,
    modality: preset.modality,
    status: 'draft',
    visibility: 'public',
    currency: input.currency,
    fee: '0',
    tiebreaks: [...preset.tiebreaks],
    duration: String(preset.matchDurationMinutes),
    phases: type === 'partido' ? 'Partido único' : preset.phases.join(', '),
    prize: '',
    rules: '',
    registrationClosesAt: '',
    startsAt: '',
    endsAt: '',
  };
}

/** Al cambiar de deporte se conservan nombre, fechas y costo; el preset manda. */
export function applySport(values: CompetitionFormValues, sport: Sport): CompetitionFormValues {
  const preset = sportPreset(sport.code);
  return {
    ...values,
    sportId: sport.id,
    sportCode: sport.code,
    modality: preset.modality,
    tiebreaks: [...preset.tiebreaks],
    duration: String(preset.matchDurationMinutes),
    phases: values.type === 'partido' ? 'Partido único' : preset.phases.join(', '),
  };
}

export function applyEventType(
  values: CompetitionFormValues,
  type: EventType,
): CompetitionFormValues {
  if (type === 'partido') return { ...values, type, phases: 'Partido único' };
  const preset = sportPreset(values.sportCode);
  return { ...values, type, phases: preset.phases.join(', ') };
}

/**
 * Convierte el formulario en el cuerpo de `POST/PATCH /eventos/competencias`.
 *
 * Solo agrega los campos que la API documentó después de la primera entrega
 * (`visibility` y `venueEstablishmentIds`) cuando aportan algo: así una sede
 * única sigue funcionando contra una API que todavía no los conoce.
 */
export function buildCompetitionInput(
  values: CompetitionFormValues,
  options: {
    extraVenueIds: string[];
    currency: string;
    timeZone?: string | null;
  },
): { errors: CompetitionFormErrors; input: CompetitionInput | null } {
  const errors: CompetitionFormErrors = {};
  const name = values.name.trim();
  if (name.length < 3) errors.name = 'El nombre necesita al menos 3 caracteres.';
  else if (name.length > 120) errors.name = 'El nombre no puede superar 120 caracteres.';

  if (!values.sportId) errors.sportId = 'Elige un deporte del catálogo.';

  const fee = parseFeeToMinor(values.fee, options.currency);
  if ('error' in fee) errors.fee = fee.error;

  const duration = Number(values.duration);
  if (!Number.isInteger(duration) || duration < 5 || duration > 240) {
    errors.duration = 'La duración debe estar entre 5 y 240 minutos.';
  }

  const phases = values.phases
    .split(',')
    .map((phase) => phase.trim())
    .filter(Boolean);
  if (phases.length === 0) errors.phases = 'Indica al menos una fase.';
  else if (phases.length > 10) errors.phases = 'Como máximo 10 fases.';
  else if (phases.some((phase) => phase.length > 40)) {
    errors.phases = 'Cada fase admite 40 caracteres como máximo.';
  }

  // Las fechas se escriben en el reloj de la sede: el navegador del operador
  // puede estar en otra zona y correría el inicio y el cierre de inscripción.
  const startsAt = localInputToIso(values.startsAt, options.timeZone);
  const endsAt = localInputToIso(values.endsAt, options.timeZone);
  const registrationClosesAt = localInputToIso(
    values.registrationClosesAt,
    options.timeZone,
  );
  const dateError = (
    value: string,
    iso: string | undefined,
    fallback: string,
  ): string | undefined => {
    if (!value || iso) return undefined;
    // Una hora que el cambio de horario borra tiene su propio mensaje: escribir
    // otra parecida guardaría un instante que la persona no eligió.
    return localInputSkippedByDst(value, options.timeZone)
      ? 'Esa hora no existe en el reloj de la sede por el cambio de horario: elige otra.'
      : fallback;
  };
  const dateIssue =
    dateError(values.startsAt, startsAt, 'La fecha de inicio no es válida.') ??
    dateError(values.endsAt, endsAt, 'La fecha de fin no es válida.') ??
    dateError(
      values.registrationClosesAt,
      registrationClosesAt,
      'El cierre de inscripción no es válido.',
    );
  if (dateIssue) errors.dates = dateIssue;
  if (!errors.dates && startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) {
    errors.dates = 'La competencia debe terminar después de empezar.';
  }
  if (
    !errors.dates &&
    registrationClosesAt &&
    startsAt &&
    new Date(registrationClosesAt) > new Date(startsAt)
  ) {
    errors.dates = 'La inscripción debe cerrar antes de que empiece la competencia.';
  }

  if (Object.keys(errors).length > 0 || 'error' in fee) {
    return { errors, input: null };
  }

  const input: CompetitionInput = {
    name,
    sportId: values.sportId,
    modality: values.modality,
    status: values.status,
    tiebreakCriteria: values.tiebreaks,
    matchDurationMinutes: duration,
    phases,
    registrationFeeMinor: fee.minor,
    currency: options.currency,
  };

  if (values.visibility === 'private') input.visibility = 'private';
  if (values.prize.trim()) input.prize = values.prize.trim();
  if (values.rules.trim()) input.rules = values.rules.trim();
  if (startsAt) input.startsAt = startsAt;
  if (endsAt) input.endsAt = endsAt;
  if (registrationClosesAt) input.registrationClosesAt = registrationClosesAt;
  if (options.extraVenueIds.length > 0) {
    input.venueEstablishmentIds = options.extraVenueIds;
  }

  return { errors, input };
}

/** Precarga el formulario de edición sin perder lo que la API no devuelve. */
export function competitionToForm(
  competition: Competition,
  currency: string,
  timeZone?: string | null,
): CompetitionFormValues {
  const preset = sportPreset(competition.sport.code);
  const singlePhase =
    competition.phases.length === 1 &&
    competition.phases[0].toLowerCase() === 'partido único';
  return {
    name: competition.name,
    sportId: competition.sport.id,
    sportCode: competition.sport.code,
    type: singlePhase ? 'partido' : 'torneo',
    modality: competition.modality,
    status: competition.status,
    visibility: competition.visibility ?? 'public',
    currency,
    fee: feeToFormValue(competition.registrationFeeMinor, currency),
    tiebreaks:
      competition.tiebreakCriteria.length > 0
        ? [...competition.tiebreakCriteria]
        : [...preset.tiebreaks],
    duration: String(competition.matchDurationMinutes ?? preset.matchDurationMinutes),
    phases: competition.phases.join(', '),
    prize: competition.prize ?? '',
    rules: competition.rules ?? '',
    registrationClosesAt: isoToLocalInput(competition.registrationClosesAt, timeZone),
    startsAt: isoToLocalInput(competition.startsAt, timeZone),
    endsAt: isoToLocalInput(competition.endsAt, timeZone),
  };
}

export interface BlockFormValues {
  matchId: string;
  establishmentId: string;
  spaceId: string;
  date: string;
  startsAt: string;
  endsAt: string;
  /** Zona de la sede elegida: fecha y horas se interpretan en ella. */
  timeZone?: string | null;
}

export interface BlockFormErrors {
  matchId?: string;
  establishmentId?: string;
  spaceId?: string;
  date?: string;
  range?: string;
}

/**
 * Fecha + horas del formulario → ISO. `date` es `YYYY-MM-DD` y las horas
 * `HH:MM`. Con `timeZone` (la de la sede) se interpretan en esa zona; sin él,
 * en la del navegador.
 */
export function blockRange(
  date: string,
  startsAt: string,
  endsAt: string,
  timeZone?: string | null,
): { startsAt: string; endsAt: string } | null {
  if (!date || !startsAt || !endsAt) return null;
  const start = wallClockInstant(date, startsAt, timeZone);
  const end = wallClockInstant(date, endsAt, timeZone);
  if (!start || !end) return null;
  if (end.getTime() <= start.getTime()) return null;
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
}

/**
 * `YYYY-MM-DD` + `HH:MM` en la zona de la sede → instante. Sin zona se usa la
 * del navegador, como antes.
 */
function wallClockInstant(
  date: string,
  time: string,
  timeZone?: string | null,
): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateMatch || !timeMatch) return null;
  const [year, month, day] = [Number(dateMatch[1]), Number(dateMatch[2]), Number(dateMatch[3])];
  const [hour, minute] = [Number(timeMatch[1]), Number(timeMatch[2])];
  if (hour > 23 || minute > 59) return null;
  const utcAsWallClock = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const check = new Date(utcAsWallClock);
  // Rechaza fechas imposibles (2027-02-31) en vez de dejarlas rodar.
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  if (!timeZone) return check;
  // La zona de la sede: se resta su offset al reloj de pared. Se recalcula una
  // vez para acertar en los cambios de horario de verano.
  const offset = zoneOffsetMs(timeZone, check);
  let instant = utcAsWallClock - offset;
  const refined = zoneOffsetMs(timeZone, new Date(instant));
  if (refined !== offset) instant = utcAsWallClock - refined;
  return new Date(instant);
}

export function buildBlockInput(values: BlockFormValues): {
  errors: BlockFormErrors;
  input: {
    establishmentId: string;
    spaceId: string;
    startsAt: string;
    endsAt: string;
  } | null;
} {
  const errors: BlockFormErrors = {};
  if (!values.matchId) errors.matchId = 'Elige el partido del bloque.';
  if (!values.establishmentId) errors.establishmentId = 'Elige la sede.';
  if (!values.spaceId) errors.spaceId = 'Elige la cancha.';
  if (!values.date) errors.date = 'Elige la fecha.';

  const range = blockRange(values.date, values.startsAt, values.endsAt, values.timeZone);
  if (!range) {
    errors.range = 'El fin del bloque debe ser posterior al inicio.';
  }

  if (Object.keys(errors).length > 0 || !range) return { errors, input: null };

  return {
    errors,
    input: {
      establishmentId: values.establishmentId,
      spaceId: values.spaceId,
      startsAt: range.startsAt,
      endsAt: range.endsAt,
    },
  };
}

const TIME_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
};

const DAY_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
};

const TIME_FORMAT = new Intl.DateTimeFormat('es-CO', TIME_FORMAT_OPTIONS);

const DAY_FORMAT = new Intl.DateTimeFormat('es-CO', DAY_FORMAT_OPTIONS);

/**
 * Formateador en la zona de la sede. Con una zona inválida cae al navegador en
 * vez de romper la pantalla.
 */
function blockFormatter(
  options: Intl.DateTimeFormatOptions,
  timeZone?: string | null,
): Intl.DateTimeFormat {
  if (!timeZone) return new Intl.DateTimeFormat('es-CO', options);
  try {
    return new Intl.DateTimeFormat('es-CO', { ...options, timeZone });
  } catch {
    return new Intl.DateTimeFormat('es-CO', options);
  }
}

export function formatBlockRange(
  startsAt: string,
  endsAt: string,
  timeZone?: string | null,
): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '—';
  const day = timeZone ? blockFormatter(DAY_FORMAT_OPTIONS, timeZone) : DAY_FORMAT;
  const time = timeZone ? blockFormatter(TIME_FORMAT_OPTIONS, timeZone) : TIME_FORMAT;
  return `${day.format(start)} · ${time.format(start)}–${time.format(end)}`;
}

/**
 * Texto del conflicto que devuelve la API al solapar un bloque. El formulario
 * se conserva; este mensaje solo explica qué franja está ocupada.
 */
export function conflictMessage(
  conflict: ScheduleConflict,
  timeZone?: string | null,
): string {
  const what = conflict.occupiedBy === 'match' ? 'otro partido' : 'una reserva';
  const code = conflict.occupyingPublicCode ? ` (${conflict.occupyingPublicCode})` : '';
  if (conflict.occupyingStartsAt && conflict.occupyingEndsAt) {
    return `Esa franja ya la ocupa ${what}${code}: ${formatBlockRange(
      conflict.occupyingStartsAt,
      conflict.occupyingEndsAt,
      timeZone,
    )}.`;
  }
  return `Esa franja ya la ocupa ${what}${code}.`;
}
