import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import type { ResidenceCity } from '../api/client';
import { Field } from './Field';
import { requiredMark } from './SelectField';

const pageSize = 30;

type Props = {
  cities: ResidenceCity[];
  value: string;
  name: string;
  ref: Ref<HTMLInputElement>;
  onChange: (code: string) => void;
  onBlur: () => void;
  loading: boolean;
  onRetry?: () => void;
  leading: ReactNode;
  error?: string;
  /** Texto de la etiqueta; por defecto, la ciudad de residencia del registro. */
  label?: ReactNode;
  /** Marca de obligatorio; por defecto sí. */
  required?: boolean;
  disabled?: boolean;
  /** Texto de búsqueda controlado por el padre (opcional). */
  search?: string;
  /** Avisa cada cambio del texto de búsqueda. */
  onSearchChange?: (text: string) => void;
};

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function cityLabel(city: ResidenceCity) {
  return city.name + ' · ' + city.department;
}

export function ResidenceCityField({
  cities,
  value,
  onChange,
  onBlur,
  loading,
  onRetry,
  error,
  label,
  required = true,
  disabled = false,
  search: searchText,
  onSearchChange,
  ...input
}: Props) {
  const id = useId();
  const [internalSearch, setInternalSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [active, setActive] = useState(-1);
  const [limit, setLimit] = useState(pageSize);
  const search = searchText ?? internalSearch;
  const unavailable = disabled || loading || !!onRetry;
  const catalog = useMemo(
    () => cities.map(city => ({ ...city, search: normalize(cityLabel(city)) })),
    [cities],
  );
  const selected = cities.find(city => city.code === value);
  const term = normalize(search);
  const options = useMemo(
    () => term ? catalog.filter(city => city.search.includes(term)) : catalog,
    [catalog, term],
  );
  const activeId = open && !unavailable && options[active] ? id + '-' + options[active].code : undefined;

  function updateSearch(text: string) {
    if (searchText === undefined) setInternalSearch(text);
    onSearchChange?.(text);
  }

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  function show(input: HTMLInputElement) {
    if (unavailable) return;
    const { top, bottom } = input.getBoundingClientRect();
    const below = window.innerHeight - bottom;
    setAbove(below < 240 && top > below);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setActive(-1);
    setLimit(pageSize);
  }

  function select(city: ResidenceCity) {
    if (unavailable) return;
    onChange(city.code);
    updateSearch('');
    close();
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (unavailable) return;
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) show(event.currentTarget);
      const next = event.key === 'ArrowDown' ? active + 1 : Math.max(active - 1, 0);
      setActive(Math.min(next, options.length - 1));
      if (next >= limit) setLimit(limit + pageSize);
    }
    if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (options[active]) select(options[active]);
      else if (options.length === 1) select(options[0]);
    }
  }

  return (
    <div className="residence-city">
      <Field
        {...input}
        label={label ?? <>Ciudad de residencia{requiredMark()}</>}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && !unavailable}
        aria-controls={open && !unavailable ? id : undefined}
        aria-activedescendant={activeId}
        autoComplete="off"
        placeholder={loading ? 'Cargando ciudades…' : 'Buscar ciudad'}
        trailing={
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
            <path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="1.8" fill="none" />
          </svg>
        }
        required={required}
        disabled={unavailable}
        error={onRetry ? 'No se pudo cargar la lista de ciudades.' : error}
        value={selected ? cityLabel(selected) : search}
        onFocus={event => {
          if (unavailable) return;
          event.target.select();
          show(event.currentTarget);
        }}
        onClick={event => {
          if (unavailable) return;
          if (selected) event.currentTarget.select();
          show(event.currentTarget);
        }}
        onBlur={() => { close(); onBlur(); }}
        onChange={event => {
          onChange('');
          updateSearch(event.target.value);
          if (!open) show(event.currentTarget);
          setActive(-1);
          setLimit(pageSize);
        }}
        onKeyDown={handleKey}
      />
      {onRetry && !disabled && <button type="button" onClick={onRetry} disabled={loading}>Reintentar</button>}
      {open && !unavailable && (
        <div className={above ? 'residence-options residence-options-above' : 'residence-options'}>
          <ul
            key={term}
            id={id}
            role="listbox"
            aria-label="Ciudades de Colombia"
            onScroll={({ currentTarget: list }) => {
              if (limit < options.length && list.scrollTop + list.clientHeight >= list.scrollHeight - 80) {
                setLimit(limit + pageSize);
              }
            }}
          >
            {options.slice(0, limit).map((city, index) => (
              <li
                key={city.code}
                id={id + '-' + city.code}
                role="option"
                aria-selected={city.code === value}
                aria-label={cityLabel(city)}
                aria-posinset={index + 1}
                aria-setsize={options.length}
                className={index === active ? 'active' : undefined}
                onMouseDown={event => event.preventDefault()}
                onClick={() => select(city)}
              >
                {city.name} <span>{city.department}</span>
              </li>
            ))}
          </ul>
          {!options.length && <p role="status">Sin coincidencias. Prueba con otro nombre.</p>}
        </div>
      )}
    </div>
  );
}
