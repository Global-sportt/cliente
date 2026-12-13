import { useId, useState, type FormEvent } from 'react';

const MAX_LENGTH = 1000;

export function ChatComposer({
  onSend,
  sending,
  draft,
  onDraftChange,
}: {
  onSend: (body: string) => Promise<void>;
  sending: boolean;
  /** Borrador controlado por el hilo abierto; sin él el compositor usa estado local. */
  draft?: string;
  onDraftChange?: (value: string) => void;
}) {
  const [localBody, setLocalBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const hintId = useId();
  const body = draft ?? localBody;
  const setBody = (value: string) => {
    onDraftChange?.(value);
    if (draft === undefined) setLocalBody(value);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      setError('Escribe un mensaje antes de enviarlo.');
      return;
    }
    if (trimmed.length > MAX_LENGTH) {
      setError(`El mensaje admite hasta ${MAX_LENGTH} caracteres.`);
      return;
    }

    setError(null);
    try {
      await onSend(trimmed);
      setBody('');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No pudimos enviar el mensaje. Intenta de nuevo.',
      );
    }
  };

  return (
    <form className="chat-composer" onSubmit={submit} aria-label="Enviar mensaje">
      <label htmlFor={inputId}>Mensaje</label>
      <textarea
        id={inputId}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={MAX_LENGTH}
        rows={3}
        aria-describedby={hintId}
        aria-invalid={error ? true : undefined}
        placeholder="Escribe tu mensaje…"
        disabled={sending}
      />
      <div className="chat-composer-foot">
        <span id={hintId} className="chat-composer-hint">
          {body.length}/{MAX_LENGTH} caracteres
        </span>
        <button className="button button-primary" type="submit" disabled={sending}>
          {sending ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
      {error ? (
        <p className="chat-composer-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
