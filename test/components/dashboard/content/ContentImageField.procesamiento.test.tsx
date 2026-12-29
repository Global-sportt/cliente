/** @vitest-environment jsdom */
import { sampleData, DATA_URL, makeFile } from './mocks/ContentImageField.procesamiento.mock';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentImageField } from '../../../../src/components/dashboard/content/ContentImageField';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fileOf(name: string, type: string, size: number): File {
  const file = new File(makeFile(), name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

/** Lector controlado: el navegador de la prueba no decodifica archivos reales. */
function stubReader(behavior: 'load' | 'error' | 'hang') {
  class FakeFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    readAsDataURL() {
      if (behavior === 'load') {
        this.result = DATA_URL;
        queueMicrotask(() => this.onload?.());
      } else if (behavior === 'error') {
        queueMicrotask(() => this.onerror?.());
      }
    }
  }
  vi.stubGlobal('FileReader', FakeFileReader);
}

function stubImage(behavior: 'load' | 'error') {
  class FakeImage {
    width = 100;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    set src(_value: string) {
      queueMicrotask(() =>
        behavior === 'load' ? this.onload?.() : this.onerror?.(),
      );
    }
  }
  vi.stubGlobal('Image', FakeImage);
}

describe('ContentImageField · preparación de la imagen', () => {
  it('acepta un PNG de exactamente 2 MB y entrega la vista previa', async () => {
    stubReader(sampleData.load);
    stubImage(sampleData.load);
    const onChange = vi.fn();
    render(<ContentImageField value={null} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Imagen o miniatura'), {
      target: { files: [fileOf(sampleData.fotoPng, sampleData.imagePng, 2 * 1024 * 1024)] },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(DATA_URL));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('conserva el archivo original si el navegador no puede decodificarlo', async () => {
    stubReader(sampleData.load);
    stubImage(sampleData.error);
    const onChange = vi.fn();
    render(<ContentImageField value={null} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Imagen o miniatura'), {
      target: { files: [fileOf(sampleData.fotoJpg, sampleData.imageJpeg, sampleData.fileOfValue)] },
    });

    // Sin decodificación no se pierde la foto: se guarda el data URL original.
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(DATA_URL));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('avisa cuando el archivo no se puede leer', async () => {
    stubReader(sampleData.error);
    const onChange = vi.fn();
    render(<ContentImageField value={null} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Imagen o miniatura'), {
      target: { files: [fileOf(sampleData.fotoJpg, sampleData.imageJpeg, sampleData.fileOfValue)] },
    });

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('No pudimos procesar la imagen.');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('muestra el progreso y bloquea el selector mientras procesa', async () => {
    stubReader(sampleData.hang);
    render(<ContentImageField value={null} onChange={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Imagen o miniatura'), {
      target: { files: [fileOf(sampleData.fotoJpg, sampleData.imageJpeg, sampleData.fileOfValue)] },
    });

    const label = await screen.findByText('Procesando…');
    expect(label.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByText('Seleccionar imagen')).toBeNull();
  });

  it('al reemplazar una imagen ofrece cambiarla en lugar de seleccionarla', () => {
    render(<ContentImageField value={DATA_URL} onChange={vi.fn()} />);

    expect(screen.getByText('Cambiar imagen')).toBeTruthy();
    expect(screen.queryByText('Seleccionar imagen')).toBeNull();
  });
});
