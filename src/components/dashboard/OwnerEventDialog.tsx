import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useToast } from '../ToastProvider';
import { ContentDialog } from './content/ContentDialog';
import { ContentField } from './content/ContentUi';
import {
  eventDurationLabel,
  findEventConflict,
  type OwnerEvent,
} from '../../mocks/ownerEvents';
import { createEvent } from '../../mocks/ownerEventsStore';
import { ownerEventSchema, type OwnerEventValues } from '../../lib/schemas';

const DEFAULT_VALUES = (date: string): OwnerEventValues => ({
  spaceId: '',
  title: '',
  date,
  startsAt: '08:00',
  endsAt: '09:00',
  notes: '',
  kind: 'event',
});

const ERROR_ORDER = ['title', 'date', 'startsAt', 'endsAt', 'notes'] as const;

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
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    watch,
    formState: { errors },
  } = useForm<OwnerEventValues>({
    resolver: zodResolver(ownerEventSchema),
    defaultValues: DEFAULT_VALUES(defaultDate),
  });

  useEffect(() => {
    if (!open) return;
    reset(DEFAULT_VALUES(defaultDate));
  }, [open, defaultDate, reset]);

  const notes = watch('notes') ?? '';
  // Inicio y fin son libres: la duración se calcula en vivo para que el dueño
  // vea el bloque que va a ocupar la cancha antes de guardarlo.
  const durationLabel = eventDurationLabel({
    startsAt: watch('startsAt') ?? '',
    endsAt: watch('endsAt') ?? '',
  });

  const submit = handleSubmit(
    (values) => {
      const spaceId = values.spaceId || null;
      const conflict = findEventConflict(events, { ...values, spaceId });
      if (conflict) {
        setError('endsAt', {
          message: `Coincide con «${conflict.title}». Elige otra franja.`,
        });
        setFocus('endsAt');
        return;
      }
      const created = createEvent({ ...values, spaceId, establishmentId });
      toast.success({
        title: 'Evento creado',
        message: `${created.title} quedó en el calendario del ${created.date}.`,
      });
      onClose();
    },
    (formErrors) => {
      const first = ERROR_ORDER.find((field) => formErrors[field]);
      if (first) setFocus(first);
    },
  );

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
          <ContentField id="event-title" label="Título" required error={errors.title?.message}>
            <input
              id="event-title"
              maxLength={70}
              placeholder="Torneo, clínica, mantenimiento…"
              aria-invalid={Boolean(errors.title) || undefined}
              aria-describedby={errors.title ? 'event-title-error' : undefined}
              {...register('title')}
            />
          </ContentField>

          <div className="content-field-row">
            <ContentField id="event-date" label="Fecha" required error={errors.date?.message}>
              <input
                id="event-date"
                type="date"
                aria-invalid={Boolean(errors.date) || undefined}
                aria-describedby={errors.date ? 'event-date-error' : undefined}
                {...register('date')}
              />
            </ContentField>
            <ContentField id="event-space" label="Cancha">
              <select id="event-space" {...register('spaceId')}>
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
            <ContentField id="event-start" label="Inicio" required error={errors.startsAt?.message}>
              <input
                id="event-start"
                type="time"
                step={900}
                aria-invalid={Boolean(errors.startsAt) || undefined}
                aria-describedby={errors.startsAt ? 'event-start-error' : undefined}
                {...register('startsAt')}
              />
            </ContentField>
            <ContentField id="event-end" label="Fin" required error={errors.endsAt?.message}>
              <input
                id="event-end"
                type="time"
                step={900}
                aria-invalid={Boolean(errors.endsAt) || undefined}
                aria-describedby={errors.endsAt ? 'event-end-error' : undefined}
                {...register('endsAt')}
              />
            </ContentField>
          </div>

          <p className="field-hint" role="status" aria-live="polite">
            {durationLabel
              ? `Duración: ${durationLabel}.`
              : 'La hora de fin debe ser posterior al inicio.'}
          </p>

          <ContentField id="event-kind" label="Tipo">
            <select id="event-kind" {...register('kind')}>
              <option value="event">Evento</option>
              <option value="block">Bloqueo de cancha</option>
            </select>
          </ContentField>

          <ContentField
            id="event-notes"
            label="Notas"
            counter={`${notes.length}/160`}
            error={errors.notes?.message}
          >
            <textarea
              id="event-notes"
              rows={3}
              maxLength={160}
              placeholder="Detalles para el equipo de la sede"
              aria-invalid={Boolean(errors.notes) || undefined}
              aria-describedby={errors.notes ? 'event-notes-error' : undefined}
              {...register('notes')}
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
