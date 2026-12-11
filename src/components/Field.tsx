import type { InputHTMLAttributes, ReactNode } from 'react';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  error?: string;
  hint?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  hideLabel?: boolean;
};

export function Field({
  label,
  error,
  hint,
  id,
  name,
  leading,
  trailing,
  hideLabel,
  ...props
}: FieldProps) {
  const labelText = typeof label === 'string' ? label : name ?? 'field';
  const inputId = id ?? name ?? labelText.toLowerCase().replace(/\s+/g, '-');
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined;
  const withIcon = Boolean(leading || trailing);

  return (
    <div
      className={`field${error ? ' field-invalid' : ''}${withIcon ? ' field-icon' : ''}${trailing ? ' field-has-trailing' : ''}`}
    >
      <label htmlFor={inputId} className={hideLabel ? 'visually-hidden' : undefined}>
        {label}
      </label>
      <div className="field-control">
        {leading && <span className="field-leading">{leading}</span>}
        <input
          {...props}
          id={inputId}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        {trailing && <span className="field-trailing">{trailing}</span>}
      </div>
      {hint && !error && (
        <span id={`${inputId}-hint`} className="field-hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${inputId}-error`} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
