/** @vitest-environment jsdom */
import { fields } from './mocks/Field.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Field } from '../../src/components/Field';

afterEach(cleanup);

describe('Field', () => {
  it('asocia etiqueta, ayuda y valor del input', () => {
    render(<Field {...fields.email} />);

    const input = screen.getByLabelText('Correo');
    expect(input.id).toBe('email');
    expect(input.getAttribute('aria-describedby')).toBe('email-hint');
    expect(screen.getByText('Usa tu correo de la cuenta')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('muestra el error y oculta la ayuda', () => {
    render(<Field {...fields.invalidEmail} />);

    const input = screen.getByLabelText('Correo');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('email-error');
    expect(screen.getByRole('alert').textContent).toBe('Correo inválido');
    expect(screen.queryByText('Ayuda')).toBeNull();
  });

  it('permite ocultar la etiqueta y añadir iconos', () => {
    render(
      <Field
        {...fields.search}
        leading={<span>{fields.leading}</span>}
        trailing={<span>{fields.trailing}</span>}
      />,
    );

    expect(screen.getByText('Buscar').className).toContain('visually-hidden');
    expect(screen.getByText('lupa')).toBeTruthy();
    expect(screen.getByText('fin')).toBeTruthy();
    expect(screen.getByPlaceholderText('Busca aquí')).toBeTruthy();
  });
});
