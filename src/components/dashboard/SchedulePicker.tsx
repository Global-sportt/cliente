import { useMemo, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { es } from 'react-day-picker/locale';
import 'react-day-picker/style.css';

export interface SlotChoice {
  date: string;
  hour: number;
}

const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];
const FIRST_HOUR = 7;
const LAST_HOUR = 21;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatHour(hour: number): string {
  const clock = hour % 12 || 12;
  return `${clock}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}

function formatDay(key: string): string {
  const date = parseKey(key);
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

function slotLabel(slot: SlotChoice): string {
  return `${formatDay(slot.date)}, ${formatHour(slot.hour)} – ${formatHour(slot.hour + 1)}`;
}


function isPast(date: string, hour: number, now: Date): boolean {
  const slot = parseKey(date);
  slot.setHours(hour, 0, 0, 0);
  return slot.getTime() <= now.getTime();
}

export function SchedulePicker({
  value,
  onChange,
}: {
  value: SlotChoice[];
  onChange: (next: SlotChoice[]) => void;
}) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [open, setOpen] = useState(false);
  const [activeDate, setActiveDate] = useState<Date>(today);
  const activeKey = dateKey(activeDate);

  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, index) => FIRST_HOUR + index);
  const chosen = new Set(value.map((slot) => `${slot.date}-${slot.hour}`));
  const markedDays = value.map((slot) => parseKey(slot.date));

  const summary =
    value.length === 0
      ? 'Selecciona fecha y horario'
      : value.length === 1
        ? slotLabel(value[0])
        : `${slotLabel(value[0])} · +${value.length - 1}`;

  const toggleSlot = (hour: number) => {
    if (chosen.has(`${activeKey}-${hour}`)) {
      onChange(value.filter((slot) => !(slot.date === activeKey && slot.hour === hour)));
      return;
    }
    onChange(
      [...value, { date: activeKey, hour }].sort((a, b) =>
        a.date === b.date ? a.hour - b.hour : a.date.localeCompare(b.date),
      ),
    );
  };

  return (
    <div className={`dash-schedule${open ? ' is-open' : ''}`}>
      <button
        className="dash-schedule-trigger"
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((current) => !current)}
      >
        <ClockIcon />
        <span>{summary}</span>
      </button>

      {open && (
        <div className="dash-schedule-panel" role="dialog" aria-label="Elegir fecha y horarios">
          <DayPicker
            mode="single"
            locale={es}
            weekStartsOn={1}
            selected={activeDate}
            onSelect={(day) => {
              if (day) setActiveDate(day);
            }}
            disabled={{ before: today }}
            modifiers={{ hasSlots: markedDays }}
            modifiersClassNames={{ hasSlots: 'has-slots' }}
          />

          <p className="dash-schedule-day">{formatDay(activeKey)}</p>
          <div className="dash-schedule-slots">
            {hours.map((hour) => {
              const blocked = isPast(activeKey, hour, new Date());
              const selected = chosen.has(`${activeKey}-${hour}`);
              return (
                <button
                  key={hour}
                  type="button"
                  disabled={blocked}
                  aria-pressed={selected}
                  className={selected ? 'is-on' : undefined}
                  onClick={() => toggleSlot(hour)}
                >
                  {formatHour(hour)} – {formatHour(hour + 1)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
