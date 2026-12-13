/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SelectField, requiredMark } from './SelectField';

afterEach(cleanup);

describe('SelectField', () => {
  it('usa el id explícito y describe el error', () => {
    render(
      <SelectField label="Sede" id="venue" error="Elige una sede">
        <option value="e1">Sede 1</option>
      </SelectField>,
    );

    const select = screen.getByRole('combobox', { name: 'Sede' });
    expect(select.id).toBe('venue');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-describedby')).toBe('venue-error');
    expect(screen.getByRole('alert').textContent).toBe('Elige una sede');
  });

  it('cae al name como id y describe la ayuda', () => {
    render(
      <SelectField label="Deporte" name="sport" hint="Solo deportes de raqueta">
        <option value="tenis">Tenis</option>
      </SelectField>,
    );

    const select = screen.getByRole('combobox', { name: 'Deporte' });
    expect(select.id).toBe('sport');
    expect(select.getAttribute('aria-invalid')).toBeNull();
    expect(select.getAttribute('aria-describedby')).toBe('sport-hint');
    expect(screen.getByText('Solo deportes de raqueta')).toBeTruthy();
  });

  it('sin id ni name usa un id estable y sin ayudas no describe nada', () => {
    render(
      <SelectField label="Turno">
        <option value="manana">Mañana</option>
      </SelectField>,
    );

    const select = screen.getByRole('combobox', { name: 'Turno' });
    expect(select.id).toBe('select-field');
    expect(select.getAttribute('aria-describedby')).toBeNull();
  });

  it('pinta la ayuda y el error a la vez sin ocultar el error', () => {
    render(
      <SelectField label="Cancha" name="court" hint="Canchas activas" error="Requerida">
        <option value="c1">Cancha 1</option>
      </SelectField>,
    );

    expect(screen.getByRole('alert').textContent).toBe('Requerida');
    expect(screen.queryByText('Canchas activas')).toBeNull();
  });

  it('acepta la marca de obligatorio', () => {
    render(<p>Campo{requiredMark()}</p>);

    expect(document.querySelector('.field-required')?.textContent).toContain('*');
  });
});
