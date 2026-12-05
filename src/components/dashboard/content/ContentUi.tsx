import type { ReactNode } from 'react';
import type { ContentFilter } from '../../../mocks/ownerContent';

export function ContentField({
  id,
  label,
  required,
  error,
  counter,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  counter?: string;
  children: ReactNode;
}) {
  return (
    <div className={`content-field${error ? ' is-invalid' : ''}`}>
      <div className="content-field-head">
        <label htmlFor={id}>
          {label}
          {required ? (
            <span className="content-req" aria-hidden="true">
              {' '}
              *
            </span>
          ) : null}
        </label>
        {counter ? <span className="content-counter">{counter}</span> : null}
      </div>
      {children}
      {error ? (
        <span id={`${id}-error`} className="field-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export interface ContentFilterCounts {
  all: number;
  active: number;
  inactive: number;
}

export function ContentFilters({
  value,
  onChange,
  counts,
}: {
  value: ContentFilter;
  onChange: (value: ContentFilter) => void;
  counts: ContentFilterCounts;
}) {
  const options: Array<{ id: ContentFilter; label: string; count: number }> = [
    { id: 'all', label: 'Todas', count: counts.all },
    { id: 'active', label: 'Activas', count: counts.active },
    { id: 'inactive', label: 'Inactivas', count: counts.inactive },
  ];

  return (
    <div className="content-filters" role="group" aria-label="Filtrar por estado">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={value === option.id ? 'is-active' : undefined}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label} ({option.count})
        </button>
      ))}
    </div>
  );
}

export function StatusPill({
  tone,
  children,
}: {
  tone: 'ok' | 'off' | 'warn' | 'expired';
  children: ReactNode;
}) {
  return <span className={`content-pill content-pill-${tone}`}>{children}</span>;
}

const CATEGORY_TONES = ['violet', 'blue', 'green', 'amber'] as const;

export function CategoryChip({ label }: { label: string }) {
  let hash = 0;
  for (let index = 0; index < label.length; index += 1) {
    hash = (hash * 31 + label.charCodeAt(index)) % 997;
  }
  const tone = CATEGORY_TONES[hash % CATEGORY_TONES.length];
  return <span className={`content-chip content-chip-${tone}`}>{label}</span>;
}

export function DemoBadge() {
  return (
    <span
      className="content-demo"
      title="Datos de demostración guardados en este navegador: la API aún no expone este módulo."
    >
      Datos demo
    </span>
  );
}
