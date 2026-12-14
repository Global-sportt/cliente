import { useEffect, useId, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import type { ResidenceCity } from '../api/client';
import { Field } from './Field';
import { requiredMark } from './SelectField';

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
};

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function label(city: ResidenceCity) {
  return city.name + ' · ' + city.department;
}

export function ResidenceCityField({
  cities, value, onChange, onBlur, loading, onRetry, error, ...input
}: Props) {
  const id = useId();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = cities.find(city => city.code === value);
  const term = normalize(search);
  const options = term ? cities.filter(city => normalize(label(city)).includes(term)) : cities;
  const activeId = open && options[active] ? id + '-' + options[active].code : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function select(city: ResidenceCity) {
    onChange(city.code);
    setSearch('');
    close();
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const last = options.length - 1;
      const previous = active <= 0 ? last : active - 1;
      setActive(event.key === 'ArrowDown' ? Math.min(active + 1, last) : previous);
    }
    if (event.key === 'Enter' && open && options.length) {
      event.preventDefault();
      if (options[active]) select(options[active]);
      else if (options.length === 1) select(options[0]);
    }
  }

  return (
    <div className="residence-city">
      <Field
        {...input}
        label={<>Ciudad de residencia{requiredMark()}</>}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={activeId}
        autoComplete="off"
        placeholder={loading ? 'Cargando ciudades…' : 'Buscar ciudad'}
        required
        disabled={loading || !!onRetry}
        error={onRetry ? 'No se pudo cargar la lista de ciudades.' : error}
        value={selected ? label(selected) : search}
        onFocus={event => {
          event.target.select();
          setOpen(true);
        }}
        onClick={event => {
          if (selected) event.currentTarget.select();
          setOpen(true);
        }}
        onBlur={() => { close(); onBlur(); }}
        onChange={event => {
          onChange('');
          setSearch(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={handleKey}
      />
      {onRetry && <button type="button" onClick={onRetry} disabled={loading}>Reintentar</button>}
      {open && (
        <div className="residence-options">
          <ul id={id} role="listbox" aria-label="Ciudades de Colombia">
            {options.map((city, index) => (
              <li
                key={city.code}
                id={id + '-' + city.code}
                role="option"
                aria-selected={city.code === value}
                className={index === active ? 'active' : undefined}
                onMouseDown={event => event.preventDefault()}
                onClick={() => select(city)}
              >
                {label(city)}
              </li>
            ))}
          </ul>
          {!options.length && <p role="status">Sin coincidencias. Prueba con otro nombre.</p>}
        </div>
      )}
    </div>
  );
}
