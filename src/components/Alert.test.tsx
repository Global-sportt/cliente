/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { Alert } from './Alert';

afterEach(cleanup);

describe('Alert', () => {
  it('no pinta nada sin error', () => {
    const { container } = render(<Alert error={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('muestra el mensaje, los motivos y el trace id de un ApiError', () => {
    render(
      <Alert
        error={
          new ApiError(422, {
            status: 422,
            code: 'VALIDATION',
            message: 'No se pudo guardar',
            trace_id: 'trace-123',
            details: { reasons: ['La cancha está ocupada.', 42, 'El pago falló.'] },
          })
        }
      />,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('No se pudo guardar')).toBeTruthy();
    expect(screen.getByText('La cancha está ocupada.')).toBeTruthy();
    expect(screen.getByText('El pago falló.')).toBeTruthy();
    expect(screen.queryByText('42')).toBeNull();
    expect(screen.getByText('trace-123')).toBeTruthy();
  });

  it('traduce un 403 al aviso de membresía y conserva el código', () => {
    render(
      <Alert
        error={
          new ApiError(403, {
            status: 403,
            code: 'FORBIDDEN',
            message: 'No tienes permisos para realizar esta acción.',
            trace_id: 'trace-403',
          })
        }
      />,
    );

    expect(screen.getByText(/Tu membresía no tiene permiso para esta acción/)).toBeTruthy();
    expect(screen.queryByText('No tienes permisos para realizar esta acción.')).toBeNull();
    expect(screen.getByText('trace-403')).toBeTruthy();
  });

  it('acepta Error, string y valores inesperados sin arrastrar el mensaje anterior', () => {
    const { rerender } = render(<Alert error={new Error('Fallo de red')} />);
    expect(screen.getByText('Fallo de red')).toBeTruthy();

    rerender(<Alert error="Texto directo" />);
    expect(screen.getByText('Texto directo')).toBeTruthy();
    expect(screen.queryByText('Fallo de red')).toBeNull();

    rerender(<Alert error={vi.fn()} />);
    expect(screen.getByText('Ocurrió un error inesperado. Intenta de nuevo.')).toBeTruthy();
    expect(screen.queryByText('Texto directo')).toBeNull();

    rerender(<Alert error={null} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
