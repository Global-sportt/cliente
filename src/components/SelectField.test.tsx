/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { requiredMark, SelectField } from './SelectField';

afterEach(cleanup);

function options() {
  return (
    <>
      <option value="a">Opción A</option>
      <option value="b">Opción B</option>
    </>
  );
}

describe('SelectField', () => {
  it('usa el nombre como id y no describe nada sin ayuda ni error', () => {
    render(
      <SelectField label="Deporte" name="sport">
        {options()}
      </SelectField>,
    );

    const select = screen.getByLabelText('Deporte') as HTMLSelectElement;
    expect(select.id).toBe('sport');
    expect(select.getAttribute('aria-describedby')).toBeNull();
    expect(select.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('respeta un id explícito y enlaza la ayuda', () => {
    render(
      <SelectField label="Moneda" id="cur" hint="Tres letras" error={undefined}>
        {options()}
      </SelectField>,
    );

    const select = screen.getByLabelText('Moneda');
    expect(select.id).toBe('cur');
    expect(select.getAttribute('aria-describedby')).toBe('cur-hint');
    expect(screen.getByText('Tres letras').id).toBe('cur-hint');
  });

  it('con error marca el campo, describe el error y oculta la ayuda', () => {
    render(
      <SelectField label="Moneda" id="cur" hint="Tres letras" error="Elige una moneda">
        {options()}
      </SelectField>,
    );

    const select = screen.getByLabelText('Moneda');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-describedby')).toBe('cur-error');
    expect(screen.getByRole('alert').textContent).toBe('Elige una moneda');
    expect(screen.queryByText('Tres letras')).toBeNull();
    expect(select.closest('.field')?.className).toContain('field-invalid');
  });

  it('cae a un id por defecto cuando no hay id ni nombre', () => {
    render(<SelectField label={requiredMark()}>{options()}</SelectField>);

    const select = document.querySelector('select') as HTMLSelectElement;
    expect(select.id).toBe('select-field');
    const label = document.querySelector('label') as HTMLLabelElement;
    expect(label.htmlFor).toBe('select-field');
  });
});
