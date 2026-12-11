/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Field } from './Field';

afterEach(cleanup);

describe('Field', () => {
  it('asocia etiqueta, ayuda y valor del input', () => {
    render(<Field label="Correo" name="email" hint="Usa tu correo de la cuenta" />);

    const input = screen.getByLabelText('Correo');
    expect(input.id).toBe('email');
    expect(input.getAttribute('aria-describedby')).toBe('email-hint');
    expect(screen.getByText('Usa tu correo de la cuenta')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('muestra el error y oculta la ayuda', () => {
    render(<Field label="Correo" name="email" hint="Ayuda" error="Correo inválido" />);

    const input = screen.getByLabelText('Correo');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-error');
    expect(screen.getByRole('alert').textContent).toBe('Correo inválido');
    expect(screen.queryByText('Ayuda')).toBeNull();
  });

  it('permite ocultar la etiqueta y añadir iconos', () => {
    render(
      <Field
        label="Buscar"
        id="search"
        hideLabel
        leading={<span>lupa</span>}
        trailing={<span>fin</span>}
        placeholder="Busca aquí"
      />,
    );

    expect(screen.getByText('Buscar').className).toContain('visually-hidden');
    expect(screen.getByText('lupa')).toBeTruthy();
    expect(screen.getByText('fin')).toBeTruthy();
    expect(screen.getByPlaceholderText('Busca aquí')).toBeTruthy();
  });
});
