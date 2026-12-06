/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '../ToastProvider';
import { listEvents, resetOwnerEvents } from '../../mocks/ownerEventsStore';
import { OwnerEventDialog } from './OwnerEventDialog';

beforeEach(() => {
  resetOwnerEvents();
});

afterEach(cleanup);

function renderDialog() {
  render(
    <ToastProvider>
      <OwnerEventDialog
        open
        establishmentId="est-1"
        spaces={[{ id: 'court-1', name: 'Cancha 1' }]}
        defaultDate="2026-12-05"
        events={[]}
        onClose={() => {}}
      />
    </ToastProvider>,
  );
}

describe('OwnerEventDialog', () => {
  it('crea un evento válido en la agenda', () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/Título/), {
      target: { value: 'Torneo interno' },
    });
    fireEvent.change(screen.getByLabelText(/Inicio/), { target: { value: '09:00' } });
    fireEvent.change(screen.getByLabelText(/Fin/), { target: { value: '11:00' } });

    const form = document.querySelector('form.event-form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    const events = listEvents('est-1');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      title: 'Torneo interno',
      date: '2026-12-05',
      startsAt: '09:00',
      endsAt: '11:00',
      spaceId: null,
      kind: 'event',
    });
  });

  it('no crea nada si el título es muy corto', () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: 'ab' } });
    const form = document.querySelector('form.event-form');
    fireEvent.submit(form!);

    expect(listEvents('est-1')).toHaveLength(0);
    expect(screen.getByText('Escribe un título de 3 a 70 caracteres.')).toBeTruthy();
  });
});
