/** @vitest-environment jsdom */
import {
  EXISTING,
  mockEstablishmentId,
  makeCases,
  mockDefaultDate,
  mockFill,
  mockFill2,
  mockFill3,
  mockFill4,
  mockFill5,
  mockFill6,
  makeTituloInput,
  makeInicioInput,
  makeFinInput,
  makeTituloInput2,
  makeInicioInput2,
  makeFinInput2,
  mockFill7,
  mockFill8,
} from './mocks/OwnerEventDialog.mock';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '../../../src/components/ToastProvider';
import { listEvents, resetOwnerEvents } from '../../../src/mocks/ownerEventsStore';
import type { OwnerEvent } from '../../../src/mocks/ownerEvents';
import { OwnerEventDialog } from '../../../src/components/dashboard/OwnerEventDialog';

beforeEach(() => {
  resetOwnerEvents();
});

afterEach(cleanup);

function renderDialog(events: OwnerEvent[] = []) {
  render(
    <ToastProvider>
      <OwnerEventDialog
        open
        establishmentId={mockEstablishmentId}
        spaces={makeCases()}
        defaultDate={mockDefaultDate}
        events={events}
        onClose={() => {}}
      />
    </ToastProvider>,
  );
}

async function fill(title: string, startsAt: string, endsAt: string) {
  fireEvent.change(screen.getByLabelText(/Título/), { target: { value: title } });
  fireEvent.change(screen.getByLabelText(/Inicio/), { target: { value: startsAt } });
  fireEvent.change(screen.getByLabelText(/Fin/), { target: { value: endsAt } });
  const form = document.querySelector('form.event-form');
  expect(form).not.toBeNull();
  fireEvent.submit(form!);
}

describe('OwnerEventDialog', () => {
  it('crea un evento válido en la agenda', async () => {
    renderDialog();

    await fill(mockFill, mockFill2, mockFill3);

    await waitFor(() => expect(listEvents(mockEstablishmentId)).toHaveLength(1));
    expect(listEvents(mockEstablishmentId)[0]).toMatchObject({
      title: 'Torneo interno',
      date: '2026-12-05',
      startsAt: '09:00',
      endsAt: '11:00',
      spaceId: null,
      kind: 'event',
    });
  });

  it('rechaza un evento que se solapa y enfoca la hora de fin', async () => {
    renderDialog([EXISTING]);

    await fill(mockFill4, mockFill5, mockFill6);

    await waitFor(() =>
      expect(screen.getByText(/Coincide con «Torneo existente»/)).toBeTruthy(),
    );
    expect(listEvents(mockEstablishmentId)).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByLabelText(/Fin/));
  });

  it('acepta un inicio y fin propios y muestra la duración', async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/Título/), makeTituloInput());
    fireEvent.change(screen.getByLabelText(/Inicio/), makeInicioInput());
    fireEvent.change(screen.getByLabelText(/Fin/), makeFinInput());

    // La duración se calcula antes de guardar: 90 minutos son 1 h 30 min.
    expect(screen.getByRole('status').textContent).toBe('Duración: 1 h 30 min.');

    fireEvent.submit(document.querySelector('form.event-form')!);

    await waitFor(() => expect(listEvents(mockEstablishmentId)).toHaveLength(1));
    expect(listEvents(mockEstablishmentId)[0]).toMatchObject({
      title: 'Clínica de saque',
      startsAt: '08:15',
      endsAt: '09:45',
    });
  });

  it('avisa cuando el fin no es posterior al inicio y no crea el evento', async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/Título/), makeTituloInput2());
    fireEvent.change(screen.getByLabelText(/Inicio/), makeInicioInput2());
    fireEvent.change(screen.getByLabelText(/Fin/), makeFinInput2());

    expect(screen.getByRole('status').textContent).toBe(
      'La hora de fin debe ser posterior al inicio.',
    );

    fireEvent.submit(document.querySelector('form.event-form')!);

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'La hora de fin debe ser posterior al inicio.',
      ),
    );
    expect(listEvents(mockEstablishmentId)).toHaveLength(0);
  });

  it('permite un horario contiguo sin solaparse', async () => {
    renderDialog([EXISTING]);

    await fill(mockFill7, mockFill3, mockFill6);

    await waitFor(() => expect(listEvents(mockEstablishmentId)).toHaveLength(1));
  });

  it('marca el campo inválido y no crea nada si el título es muy corto', async () => {
    renderDialog();

    await fill(mockFill8, mockFill2, mockFill5);

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Escribe un título de 3 a 70 caracteres.',
      ),
    );
    expect(listEvents(mockEstablishmentId)).toHaveLength(0);
    const input = screen.getByLabelText(/Título/);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('event-title-error');
  });
});
