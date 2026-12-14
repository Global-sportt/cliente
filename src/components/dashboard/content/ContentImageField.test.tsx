/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentImageField } from './ContentImageField';

afterEach(cleanup);

function fileOf(name: string, type: string, size: number): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('ContentImageField', () => {
  it('sin imagen muestra el selector y la etiqueta por defecto', () => {
    render(<ContentImageField value={null} onChange={vi.fn()} />);

    expect(screen.getByText('Imagen o miniatura')).toBeTruthy();
    expect(screen.getByText('Seleccionar imagen')).toBeTruthy();
    expect(screen.queryByText('Quitar imagen')).toBeNull();
  });

  it('con imagen muestra la vista previa y permite quitarla', () => {
    const onChange = vi.fn();
    render(<ContentImageField value="data:image/png;base64,abc" onChange={onChange} />);

    expect(screen.getByAltText('Vista previa de la imagen')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar imagen' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('rechaza archivos que no son JPG o PNG', () => {
    render(<ContentImageField value={null} onChange={vi.fn()} label="Foto" />);

    fireEvent.change(screen.getByLabelText('Foto'), {
      target: { files: [fileOf('doc.pdf', 'application/pdf', 10)] },
    });

    expect(screen.getByRole('alert').textContent).toBe('Usa una imagen JPG o PNG.');
  });

  it('rechaza imágenes de más de 2 MB', () => {
    render(<ContentImageField value={null} onChange={vi.fn()} label="Foto" />);

    fireEvent.change(screen.getByLabelText('Foto'), {
      target: { files: [fileOf('foto.jpg', 'image/jpeg', 3 * 1024 * 1024)] },
    });

    expect(screen.getByRole('alert').textContent).toBe(
      'La imagen no puede superar 2 MB.',
    );
  });

  it('ignora un drop sin archivos', () => {
    render(<ContentImageField value={null} onChange={vi.fn()} label="Foto" />);

    const zone = screen.getByText('Seleccionar imagen').closest('.content-image-drop');
    fireEvent.drop(zone as HTMLElement, { dataTransfer: { files: [] } });

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('prioriza el error de la API sobre el local', () => {
    render(<ContentImageField value={null} onChange={vi.fn()} error="La foto es obligatoria" />);

    expect(screen.getByRole('alert').textContent).toBe('La foto es obligatoria');
    expect(document.querySelector('.content-image.is-invalid')).toBeTruthy();
  });
});
