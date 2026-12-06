import { useEffect, useState, type FormEvent } from 'react';
import { useToast } from '../ToastProvider';
import { ContentDialog } from './content/ContentDialog';
import { ContentField } from './content/ContentUi';
import {
  findEventConflict,
  validateEventDraft,
  type EventFieldErrors,
  type OwnerEvent,
  type OwnerEventDraft,
  type OwnerEventKind,
} from '../../mocks/ownerEvents';
import { createEvent } from '../../mocks/ownerEventsStore';

const DEFAULT_DRAFT = (date: string): OwnerEventDraft => ({
  spaceId: null,
  title: '',
  date,
  startsAt: '08:00',
  endsAt: '09:00',
  notes: '',
  kind: 'event',
});

export function OwnerEventDialog({
  open,
  establishmentId,
  spaces,
  defaultDate,
  events,
  onClose,
}: {
  open: boolean;
  establishmentId: string;
  spaces: Array<{ id: string; name: string }>;
  defaultDate: string;
  events: readonly OwnerEvent[];
  onClose: () => void;
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<OwnerEventDraft>(() => DEFAULT_DRAFT(defaultDate));
  const [errors, setErrors] = useState<EventFieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setDraft(DEFAULT_DRAFT(defaultDate));
    setErrors({});
  }, [open, defaultDate]);

  function update<K extends keyof OwnerEventDraft>(field: K, value: OwnerEventDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validateEventDraft(draft);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const conflict = findEventConflict(events, draft);
    if (conflict) {
      setErrors({ endsAt: `Coincide con «${conflict.title}». Elige otra franja.` });
      return;
    }
    const created = createEvent({ ...draft, establishmentId });
    toast.success({
      title: 'Evento creado',
      message: `${created.title} quedó en el calendario del ${created.date}.`,
    });
    onClose();
  }

  return (
    <ContentDialog open={open} labelledBy="event-dialog-title" onClose={onClose}>
      <div className="content-detail">
        <header className="content-detail-head">
          <h2 id="event-dialog-title">Nuevo evento</h2>
          <button type="button" className="button button-ghost button-compact" onClick={onClose}>
            Cerrar
          </button>
        </header>
        <form className="content-form event-form" onSubmit={submit} noValidate>
          <ContentField id="event-title" label="Título" required error={errors.title}>
            <input
              id="event-title"
              value={draft.title}
              maxLength={70}
              placeholder="Torneo, clínica, mantenimiento…"
              onChange={(event) => update('title', event.target.value)}
            />
          </ContentField>

          <div className="content-field-row">
            <ContentField id="event-date" label="Fecha" required error={errors.date}>
              <input
                id="event-date"
                type="date"
                value={draft.date}
                onChange={(event) => update('date', event.target.value)}
              />
            </ContentField>
            <ContentField id="event-space" label="Cancha">
              <select
                id="event-space"
                value={draft.spaceId ?? ''}
                onChange={(event) => update('spaceId', event.target.value || null)}
              >
                <option value="">Toda la sede</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
            </ContentField>
          </div>

          <div className="content-field-row">
            <ContentField id="event-start" label="Inicio" required error={errors.startsAt}>
              <input
                id="event-start"
                type="time"
                step={900}
                value={draft.startsAt}
                onChange={(event) => update('startsAt', event.target.value)}
              />
            </ContentField>
            <ContentField id="event-end" label="Fin" required error={errors.endsAt}>
              <input
                id="event-end"
                type="time"
                step={900}
                value={draft.endsAt}
                onChange={(event) => update('endsAt', event.target.value)}
              />
            </ContentField>
          </div>

          <ContentField id="event-kind" label="Tipo">
            <select
              id="event-kind"
              value={draft.kind}
              onChange={(event) => update('kind', event.target.value as OwnerEventKind)}
            >
              <option value="event">Evento</option>
              <option value="block">Bloqueo de cancha</option>
            </select>
          </ContentField>

          <ContentField
            id="event-notes"
            label="Notas"
            counter={`${draft.notes.length}/160`}
            error={errors.notes}
          >
            <textarea
              id="event-notes"
              rows={3}
              maxLength={160}
              value={draft.notes}
              placeholder="Detalles para el equipo de la sede"
              onChange={(event) => update('notes', event.target.value)}
            />
          </ContentField>

          <div className="content-actions">
            <button type="button" className="button button-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="button button-primary">
              Guardar evento
            </button>
          </div>
        </form>
      </div>
    </ContentDialog>
  );
}
