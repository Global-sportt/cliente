/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatComposer } from './ChatComposer';

afterEach(cleanup);

describe('ChatComposer', () => {
  it('valida el vacío y limpia el texto cuando el envío funciona', async () => {
    const onSend = vi.fn(async () => {});
    render(<ChatComposer onSend={onSend} sending={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Escribe un mensaje antes de enviarlo.',
    );

    const field = screen.getByLabelText('Mensaje') as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: '  Hola  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => expect(onSend).toHaveBeenCalledWith('Hola'));
    expect(field.value).toBe('');
  });

  it('conserva el texto y avisa si el envío falla', async () => {
    const onSend = vi.fn(async () => {
      throw new Error('Sin conexión');
    });
    render(<ChatComposer onSend={onSend} sending={false} />);

    const field = screen.getByLabelText('Mensaje') as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'Mensaje pendiente' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Sin conexión');
    expect(field.value).toBe('Mensaje pendiente');
  });

  it('rechaza un texto que supera el límite del contrato', async () => {
    const onSend = vi.fn(async () => {});
    render(<ChatComposer onSend={onSend} sending={false} />);

    fireEvent.change(screen.getByLabelText('Mensaje'), {
      target: { value: 'x'.repeat(1001) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(screen.getByRole('alert').textContent).toBe(
      'El mensaje admite hasta 1000 caracteres.',
    );
    expect(onSend).not.toHaveBeenCalled();
  });

  it('usa el borrador controlado por el hilo abierto', async () => {
    function Controlled() {
      const [draft, setDraft] = useState('Borrador de Ana');
      return (
        <ChatComposer
          draft={draft}
          onDraftChange={setDraft}
          onSend={async () => {}}
          sending={false}
        />
      );
    }
    render(<Controlled />);

    const field = screen.getByLabelText('Mensaje') as HTMLTextAreaElement;
    expect(field.value).toBe('Borrador de Ana');

    fireEvent.change(field, { target: { value: 'Borrador de Beto' } });
    expect(field.value).toBe('Borrador de Beto');

    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(field.value).toBe(''));
  });

  it('deshabilita el campo y el botón mientras envía', () => {
    render(<ChatComposer onSend={async () => {}} sending />);

    expect(
      (screen.getByLabelText('Mensaje') as HTMLTextAreaElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Enviando…' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
