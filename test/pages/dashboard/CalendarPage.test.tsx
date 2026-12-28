/** @vitest-environment jsdom */
import {
  sampleData,
  agendaForDay,
  makeCases,
  mockEstablishmentId,
  mockToday,
  makeCancelledId,
  mockSpaceId,
  mockSlug,
  mockBookingId,
  mockPublicCode,
  makePlayer,
  makeSpace,
  makeFillEvent,
  makeFillEvent2,
  makeFechaInput,
  makeFinInput,
  makeFillEvent3,
  mockSetItem,
  makeEventsAndSeeded,
} from './mocks/CalendarPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Booking } from '../../../src/api/venue';
import { listEvents, resetOwnerEvents } from '../../../src/mocks/ownerEventsStore';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  fetchAgenda: vi.fn(),
  updateBookingStatus: vi.fn(),
  venue: {
    establishmentId: 'est-1' as string | null,
    today: '2026-12-05' as string | null,
  },
}));
const caps = vi.hoisted(() => ({ allowed: true }));

vi.mock('../../../src/api/venue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/venue')>();
  return {
    ...actual,
    fetchAgenda: api.fetchAgenda,
    updateBookingStatus: api.updateBookingStatus,
  };
});

vi.mock('../../../src/auth/useCapabilities', () => ({
  useCapabilities: () => ({ hasCapability: (code: string) => code === 'eventos.gestionar' && caps.allowed, isLoading: false }),
}));

vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => ({ venues: [], establishmentId: api.venue.establishmentId }),
}));

vi.mock('../../../src/dashboard/useVenueData', () => ({
  useVenueData: () => ({
    venues: [{ id: initialStateData.estId, name: initialStateData.name }],
    venue: { id: initialStateData.estId, name: initialStateData.name },
    establishmentId: api.venue.establishmentId,
    today: api.venue.today,
    timeZone: initialStateData.timeZone,
    currency: initialStateData.currency,
    courts: [
      {
        id: initialStateData.spaceId,
        establishmentId: initialStateData.estId,
        name: initialStateData.name2,
        status: initialStateData.status,
        image: initialStateData.image,
        sport: initialStateData.sport,
      },
    ],
    courtCount: initialStateData.courtCount,
    pendingEstablishments: false,
  }),
}));

import { ToastProvider } from '../../../src/components/ToastProvider';
import { CalendarPage } from '../../../src/pages/dashboard/CalendarPage';

afterEach(cleanup);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={makeCases()}>
        <ToastProvider>
          <CalendarPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function openEventDialog() {
  fireEvent.click(screen.getByRole('button', { name: /Nuevo evento/ }));
  return document.querySelector('form.event-form') as HTMLFormElement;
}

function fillEvent(values: { title: string; date?: string; start?: string; end?: string }) {
  fireEvent.change(screen.getByLabelText(/Título/), { target: { value: values.title } });
  if (values.date !== undefined) {
    fireEvent.change(screen.getByLabelText(/Fecha/), { target: { value: values.date } });
  }
  if (values.start) {
    fireEvent.change(screen.getByLabelText(/Inicio/), { target: { value: values.start } });
  }
  if (values.end) {
    fireEvent.change(screen.getByLabelText(/Fin/), { target: { value: values.end } });
  }
}

describe('CalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetOwnerEvents();
    caps.allowed = true;
    api.venue.establishmentId = mockEstablishmentId;
    api.venue.today = mockToday;
    api.fetchAgenda.mockImplementation((_id: string, day: string) =>
      Promise.resolve(agendaForDay(day)),
    );
    api.updateBookingStatus.mockResolvedValue(makeCancelledId() satisfies Booking);
  });

  it('muestra las reservas y los eventos del día en la agenda', async () => {
    renderPage();

    expect(await screen.findByText('Ana Pérez')).toBeTruthy();
    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    expect(screen.getByText('Torneo relámpago')).toBeTruthy();
    expect(screen.queryByText('Mantenimiento de cancha')).toBeNull();
    expect(screen.getByText(/1 reservas · 1 eventos/)).toBeTruthy();
    expect(screen.getByText('Diciembre de 2026')).toBeTruthy();
    expect(screen.getAllByLabelText('Tiene eventos')).toHaveLength(2);
  });

  it('muestra el rango completo de una reserva de varias horas', async () => {
    api.fetchAgenda.mockImplementation((_id: string, day: string) =>
      Promise.resolve({
        ...agendaForDay(day),
        spaces: [
          {
            id: mockSpaceId,
            name: sampleData.name,
            slug: mockSlug,
            bookings: [
              {
                id: mockBookingId,
                publicCode: mockPublicCode,
                startsAt: `${day}T15:00:00.000Z`,
                endsAt: `${day}T17:00:00.000Z`,
                status: sampleData.status,
                totalMinor: sampleData.totalMinor,
                currency: sampleData.currency,
                player: makePlayer(),
                space: makeSpace(),
              },
            ],
          },
        ],
      }),
    );

    renderPage();

    // El calendario real pinta el rango guardado, no una franja de una hora.
    expect(
      await screen.findByText(/10:00 a\. m\. – 12:00 p\. m\./),
    ).toBeTruthy();
  });

  it('crea un evento válido y lo pinta junto a las reservas', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    const form = openEventDialog();
    fillEvent(makeFillEvent());
    fireEvent.submit(form);

    expect(await screen.findByText('Clínica de saque')).toBeTruthy();
    expect(screen.getByText(/1 reservas · 2 eventos/)).toBeTruthy();
    // El evento guarda su propio rango y el listado muestra la duración.
    expect(screen.getByText(/9:00 a\. m\. – 10:30 a\. m\. · 1 h 30 min/)).toBeTruthy();
    expect(screen.getByText('Ana Pérez')).toBeTruthy();

    const events = listEvents(mockEstablishmentId);
    expect(events).toHaveLength(3);
    expect(events.some((event) => event.title === 'Clínica de saque')).toBe(true);
  });

  it('rechaza un evento que termina antes de empezar o sin fecha', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    let form = openEventDialog();
    fillEvent(makeFillEvent2());
    fireEvent.submit(form);

    expect(await screen.findByText('La hora de fin debe ser posterior al inicio.')).toBeTruthy();
    expect(listEvents(mockEstablishmentId)).toHaveLength(2);

    fireEvent.change(screen.getByLabelText(/Fecha/), makeFechaInput());
    fireEvent.change(screen.getByLabelText(/Fin/), makeFinInput());
    form = document.querySelector('form.event-form') as HTMLFormElement;
    fireEvent.submit(form);

    expect(await screen.findByText('Elige una fecha válida.')).toBeTruthy();
    expect(listEvents(mockEstablishmentId)).toHaveLength(2);
  });

  it('no crea un evento que se solapa con otro de la misma franja', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    const form = openEventDialog();
    fillEvent(makeFillEvent3());
    fireEvent.submit(form);

    expect(
      await screen.findByText('Coincide con «Torneo relámpago». Elige otra franja.'),
    ).toBeTruthy();
    expect(listEvents(mockEstablishmentId)).toHaveLength(2);
    expect(screen.queryByText('Charla de táctica')).toBeNull();
  });

  it('elimina un evento y lo quita de la vista', async () => {
    renderPage();
    await screen.findByText('Torneo relámpago');

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar Torneo relámpago' }));

    await waitFor(() => expect(screen.queryByText('Torneo relámpago')).toBeNull());
    expect(listEvents(mockEstablishmentId)).toHaveLength(1);
    expect(screen.getByText('Torneo relámpago salió del calendario.')).toBeTruthy();
  });

  it('avisa cuando la baja no se pudo guardar', async () => {
    // La v1 trae un evento que la migración no puede copiar (cuota) y la
    // marca de baja tampoco cabe: el store real devuelve una baja no durable.
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify(makeEventsAndSeeded()),
    );

    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (String(key).endsWith('.migration')) {
        originalSetItem.call(this, key, value);
        return;
      }
      throw new Error('QuotaExceededError');
    });

    try {
      renderPage();
      await screen.findByText('Evento v1');

      fireEvent.click(screen.getByRole('button', { name: 'Eliminar Evento v1' }));

      expect(await screen.findByText('Baja solo en esta pestaña')).toBeTruthy();
      expect(
        screen.getByText(/la baja no se pudo guardar: al recargar podría reaparecer/),
      ).toBeTruthy();
      // El aviso de éxito no debe convivir con el de baja no guardada.
      expect(screen.queryByText('Evento eliminado')).toBeNull();
      await waitFor(() => expect(screen.queryByText('Evento v1')).toBeNull());
    } finally {
      setItem.mockRestore();
    }
  });

  it('navega entre meses del calendario', async () => {
    renderPage();
    await screen.findByText('Ana Pérez');

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('Enero de 2027')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(screen.getByText('Noviembre de 2026')).toBeTruthy();
  });

  it('cancela una reserva desde el detalle y avisa', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Ana Pérez/ }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Cambiar estado')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelada' }));

    await waitFor(() =>
      expect(api.updateBookingStatus).toHaveBeenCalledWith('est-1', 'bk-1', 'cancelled'),
    );
    expect(await screen.findByText('Reserva cancelada')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('sin sede activa no rompe y deshabilita crear eventos', () => {
    api.venue.establishmentId = null;
    api.venue.today = null;

    renderPage();

    expect(screen.getByText('No hay una sede activa.')).toBeTruthy();
    expect(screen.getByText(/Calendario de la sede/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Nuevo evento/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(api.fetchAgenda).not.toHaveBeenCalled();
  });

  it('oculta la gestión de eventos sin la capacidad eventos.gestionar', async () => {
    caps.allowed = false;

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Calendario' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nuevo evento/ })).toBeNull();
    expect(screen.queryByLabelText('Eliminar Clase de prueba')).toBeNull();
    expect(
      screen.getByText('Tu plan no incluye la gestión de eventos.'),
    ).toBeTruthy();
  });
});
