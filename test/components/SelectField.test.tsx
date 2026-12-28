/** @vitest-environment jsdom */
import { selectFields } from './mocks/SelectField.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SelectField, requiredMark } from '../../src/components/SelectField';

afterEach(cleanup);

describe('SelectField', () => {
  it('usa el name como id y enlaza la etiqueta', () => {
    render(
      <SelectField {...selectFields.sport}>
        <option value={selectFields.sportOption.value}>{selectFields.sportOption.label}</option>
      </SelectField>,
    );

    const select = screen.getByLabelText('Deporte');
    expect(select.id).toBe('sport');
    expect(select.getAttribute('aria-invalid')).toBeNull();
    expect(select.getAttribute('aria-describedby')).toBeNull();
  });

  it('prefiere el id explícito y describe la ayuda', () => {
    render(
      <SelectField {...selectFields.venue}>
        <option value="">{selectFields.placeholder}</option>
      </SelectField>,
    );

    const select = screen.getByLabelText('Sede');
    expect(select.id).toBe('venue');
    expect(select.getAttribute('aria-describedby')).toBe('venue-hint');
    expect(screen.getByText('Solo sedes activas')).toBeTruthy();
  });

  it('un error reemplaza la ayuda y se anuncia', () => {
    render(
      <SelectField {...selectFields.plan}>
        <option value="">{selectFields.placeholder}</option>
      </SelectField>,
    );

    const select = screen.getByLabelText('Plan');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-describedby')).toBe('plan-error');
    expect(screen.queryByText('Elige uno')).toBeNull();
    expect(screen.getByRole('alert').textContent).toBe('El plan es obligatorio');
  });

  it('sin id ni name cae a un id estable', () => {
    render(
      <SelectField {...selectFields.fallback}>
        <option value="">{selectFields.placeholder}</option>
      </SelectField>,
    );

    expect(screen.getByLabelText('Tipo').id).toBe('select-field');
  });

  it('requiredMark añade el asterisco decorativo', () => {
    const { container } = render(<p>{requiredMark()}</p>);
    expect(container.querySelector('.field-required')?.textContent).toContain('*');
  });
});
