import { useId, useState, type DragEvent } from 'react';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_WIDTH = 720;
const ACCEPTED = ['image/jpeg', 'image/png'];

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No pudimos leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('La imagen no es válida.'));
    image.src = src;
  });
}

/**
 * Reduce la imagen antes de guardarla: localStorage tiene ~5 MB y una foto de
 * cámara sin comprimir lo llena con dos publicaciones.
 */
async function toPreview(file: File): Promise<string> {
  const original = await readAsDataUrl(file);
  try {
    const image = await loadImage(original);
    const scale = Math.min(1, MAX_WIDTH / image.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return original;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return original;
  }
}

export function ContentImageField({
  value,
  onChange,
  label = 'Imagen o miniatura',
  error,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  error?: string;
}) {
  const inputId = useId();
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const message = error ?? localError;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);

    if (!ACCEPTED.includes(file.type)) {
      setLocalError('Usa una imagen JPG o PNG.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError('La imagen no puede superar 2 MB.');
      return;
    }

    setBusy(true);
    try {
      onChange(await toPreview(file));
    } catch {
      setLocalError('No pudimos procesar la imagen.');
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    void handleFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div className={`content-image${message ? ' is-invalid' : ''}`}>
      <span className="content-label">{label}</span>
      <div
        className="content-image-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
      >
        <div className="content-image-preview">
          {value ? (
            <img src={value} alt="Vista previa de la imagen" />
          ) : (
            <span className="content-image-empty" aria-hidden="true">
              <ImageGlyph />
            </span>
          )}
        </div>
        <div className="content-image-copy">
          <label
            htmlFor={inputId}
            className={`content-upload${busy ? ' is-busy' : ''}`}
            aria-disabled={busy || undefined}
            onClick={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            {busy ? 'Procesando…' : value ? 'Cambiar imagen' : 'Seleccionar imagen'}
          </label>
          <p>Arrastra una imagen aquí o selecciona un archivo.</p>
          <small>JPG, PNG (máx. 2 MB)</small>
        </div>
      </div>
      <input
        id={inputId}
        className="content-file"
        type="file"
        accept="image/jpeg,image/png"
        aria-label={label}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {value ? (
        <button
          type="button"
          className="content-image-remove"
          onClick={() => onChange(null)}
        >
          Quitar imagen
        </button>
      ) : null}
      {message ? (
        <span className="field-error" role="alert">
          {message}
        </span>
      ) : null}
    </div>
  );
}

function ImageGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m4 17 4.5-4.5 3 3L15 12l4.5 4.5" />
    </svg>
  );
}
