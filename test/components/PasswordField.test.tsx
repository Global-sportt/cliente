/** @vitest-environment jsdom */
import { mockDefaultValue, makeInput } from './mocks/PasswordField.mock';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PasswordField } from '../../src/components/PasswordField';

afterEach(cleanup);

describe('PasswordField', () => {
  it('empieza oculta y alterna entre password y text con aria-label y aria-pressed', () => {
    render(
      <PasswordField
        label="Contraseña"
        name="password"
        autoComplete="new-password"
      />,
    );

    const input = screen.getByLabelText('Contraseña') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(input.autocomplete).toBe('new-password');

    const show = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(show.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(show);

    expect(input.type).toBe('text');
    const hide = screen.getByRole('button', { name: 'Ocultar contraseña' });
    expect(hide.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(hide);

    expect(input.type).toBe('password');
    const showAgain = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(showAgain.getAttribute('aria-pressed')).toBe('false');
  });

  it('no dispara el submit del formulario y conserva el valor al alternar', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());

    render(
      <form onSubmit={onSubmit}>
        <PasswordField label="Contraseña" name="password" defaultValue={mockDefaultValue} />
      </form>,
    );

    const input = screen.getByLabelText('Contraseña') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(input.value).toBe('secreto-123');
    expect(input.type).toBe('text');
  });

  it('mantiene el estado de visibilidad independiente para cada campo', () => {
    render(
      <>
        <PasswordField label="Contraseña" name="password" />
        <PasswordField label="Confirmar contraseña" name="confirmPassword" />
      </>,
    );

    const first = screen.getByLabelText('Contraseña') as HTMLInputElement;
    const second = screen.getByLabelText('Confirmar contraseña') as HTMLInputElement;
    const toggles = screen.getAllByRole('button', { name: 'Mostrar contraseña' });
    expect(toggles).toHaveLength(2);

    fireEvent.click(toggles[0]);

    expect(first.type).toBe('text');
    expect(second.type).toBe('password');
    expect(screen.getAllByRole('button', { name: 'Mostrar contraseña' })).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Ocultar contraseña' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('acepta valor controlado y conserva las props del input y del campo', () => {
    function Controlled() {
      const [value, setValue] = useState('');
      return (
        <PasswordField
          label="Contraseña"
          name="password"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete="current-password"
          leading={<span>candado</span>}
          hint="Mínimo 12 caracteres"
          required
        />
      );
    }

    render(<Controlled />);

    const input = screen.getByLabelText('Contraseña') as HTMLInputElement;
    expect(screen.getByText('candado')).toBeTruthy();
    expect(screen.getByText('Mínimo 12 caracteres')).toBeTruthy();
    expect(input.required).toBe(true);
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toBe('password-hint');
    const hint = document.getElementById(describedBy!);
    expect(hint).not.toBeNull();
    expect(hint?.textContent).toContain('Mínimo 12 caracteres');

    fireEvent.change(input, makeInput());
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));

    expect(input.type).toBe('text');
    expect(input.value).toBe('nueva-clave-123');
    expect(input.autocomplete).toBe('current-password');
  });
});
