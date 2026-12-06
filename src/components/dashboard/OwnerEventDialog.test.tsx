/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '../ToastProvider';
import { listEvents, resetOwnerEvents } from '../../mocks/ownerEventsStore';
import type { OwnerEvent } from '../../mocks/ownerEvents';
import { OwnerEventDialog } from './OwnerEventDialog';

const EXISTING: OwnerEvent = {
  id: 'event-1',
  establishmentId: 'est-1',
  spaceId: null,
  title: 'Torneo existente',
  date: '2026-12-05',
  startsAt: '09:00',
  endsAt: '11:00',
  notes: '',
  kind: 'event',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

beforeEach(() => {
  resetOwnerEvents();
});

afterEach(cleanup);

function renderDialog(events: OwnerEvent[] = []) {
  render(
    <ToastProvider>
      <OwnerEventDialog
        open
        establishmentId="est-1"
        spaces={[{ id: 'court-1', name: 'Cancha 1' }]}
        defaultDate="2026-12-05"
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

    await fill('Torneo interno', '09:00', '11:00');

    await waitFor(() => expect(listEvents('est-1')).toHaveLength(1));
    expect(listEvents('est-1')[0]).toMatchObject({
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

    await fill('Otro torneo', '10:00', '12:00');

    await waitFor(() =>
      expect(screen.getByText(/Coincide con «Torneo existente»/)).toBeTruthy(),
    );
    expect(listEvents('est-1')).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByLabelText(/Fin/));
  });

  it('permite un horario contiguo sin solaparse', async () => {
    renderDialog([EXISTING]);

    await fill('Después del torneo', '11:00', '12:00');

    await waitFor(() => expect(listEvents('est-1')).toHaveLength(1));
  });

  it('marca el campo inválido y no crea nada si el título es muy corto', async () => {
    renderDialog();

    await fill('ab', '09:00', '10:00');

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Escribe un título de 3 a 70 caracteres.',
      ),
    );
    expect(listEvents('est-1')).toHaveLength(0);
    const input = screen.getByLabelText(/Título/);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('event-title-error');
  });
});
