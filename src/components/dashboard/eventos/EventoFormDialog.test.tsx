/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Competition } from '../../../api/eventos';

const api = vi.hoisted(() => ({
  createCompetition: vi.fn(),
  updateCompetition: vi.fn(),
}));

vi.mock('../../../api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/eventos')>();
  return {
    ...actual,
    createCompetition: api.createCompetition,
    updateCompetition: api.updateCompetition,
  };
});

const venueApi = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));

vi.mock('../../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/establishments')>();
  return {
    ...actual,
    fetchEstablishment: venueApi.fetchEstablishment,
  };
});

vi.mock('../../../auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'authenticated' }),
}));

import { ToastProvider } from '../../ToastProvider';
import { EventoFormDialog } from './EventoFormDialog';

afterEach(cleanup);

const SPORTS = [
  { id: 'sport-futbol', code: 'futbol', name: 'Fútbol' },
  { id: 'sport-padel', code: 'padel', name: 'Pádel' },
];

const VENUES = [
  { id: 'est-1', name: 'Sede Norte' },
  { id: 'est-2', name: 'Sede Sur' },
];

const competition: Competition = {
  id: 'c1',
  establishmentId: 'est-1',
  sport: SPORTS[0],
  name: 'Copa Vieja',
  modality: 'teams',
  status: 'draft',
  visibility: 'public',
  venues: [
    { establishmentId: 'est-1', name: 'Sede Norte', slug: 'norte', isPrimary: true },
    { establishmentId: 'est-2', name: 'Sede Sur', slug: 'sur', isPrimary: false },
  ],
  registrationFeeMinor: '50000',
  currency: 'COP',
  tiebreakCriteria: ['puntos'],
  matchDurationMinutes: 90,
  phases: ['grupos', 'final'],
  prize: null,
  rules: null,
  registrationClosesAt: null,
  startsAt: null,
  endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

/** Competencia con fechas: los instantes de la API, no horas de pared. */
const datedCompetition: Competition = {
  ...competition,
  registrationClosesAt: '2027-04-09T14:00:00.000Z',
  startsAt: '2027-04-10T14:00:00.000Z',
  endsAt: '2027-04-10T22:00:00.000Z',
};

/** Promesa que la prueba resuelve a mano: simula la ficha que llega tarde. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function renderDialog(options: { competition?: Competition | null } = {}) {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EventoFormDialog
          open
          establishmentId="est-1"
          currency="COP"
          sports={SPORTS}
          venues={VENUES}
          competition={options.competition ?? null}
          onClose={onClose}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

beforeEach(() => {
  venueApi.fetchEstablishment.mockReset().mockResolvedValue({
    id: 'est-1',
    name: 'Sede Norte',
    timezone: 'America/Bogota',
  });
  api.createCompetition.mockReset().mockResolvedValue({
    id: 'c-new',
    name: 'Copa Nueva',
    status: 'published',
  });
  api.updateCompetition.mockReset().mockResolvedValue({
    id: 'c1',
    name: 'Copa Vieja',
    status: 'draft',
  });
});

describe('EventoFormDialog', () => {
  it('adapta duración y fases al deporte y al tipo', async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Copa Nueva' },
    });
    fireEvent.change(screen.getByLabelText(/^Deporte/), { target: { value: 'sport-padel' } });

    const duration = screen.getByLabelText(/Duración de partido/) as HTMLInputElement;
    expect(duration.value).toBe('60');

    fireEvent.click(screen.getByRole('button', { name: 'Partido único' }));
    const phases = screen.getByLabelText(/^Fases/) as HTMLInputElement;
    expect(phases.value).toBe('Partido único');
  });

  it('envía las sedes extra autorizadas y el costo en unidades mínimas', async () => {
    api.createCompetition.mockResolvedValue({
      id: 'c-new',
      name: 'Copa Nueva',
      status: 'published',
    });
    const { onClose } = renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Copa Nueva' },
    });
    fireEvent.change(screen.getByLabelText(/^Costo de inscripción/), {
      target: { value: '50.000' },
    });
    fireEvent.click(screen.getByLabelText('Sede Sur'));
    fireEvent.click(screen.getByRole('button', { name: 'Partido único' }));

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Crear competencia' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Crear competencia' }));

    await waitFor(() => expect(api.createCompetition).toHaveBeenCalledTimes(1));
    const [establishmentId, input] = api.createCompetition.mock.calls[0];
    expect(establishmentId).toBe('est-1');
    expect(input).toMatchObject({
      name: 'Copa Nueva',
      sportId: 'sport-futbol',
      registrationFeeMinor: 50000,
      currency: 'COP',
      phases: ['Partido único'],
      venueEstablishmentIds: ['est-2'],
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('precarga la competencia al editar y guarda los cambios', async () => {
    const { onClose } = renderDialog({ competition });

    expect((screen.getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe('Copa Vieja');
    expect((screen.getByLabelText(/^Fases/) as HTMLInputElement).value).toBe(
      'grupos, final',
    );
    expect((screen.getByLabelText('Sede Sur') as HTMLInputElement).checked).toBe(true);

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Copa Corregida' },
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Guardar cambios' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.updateCompetition).toHaveBeenCalledTimes(1));
    expect(api.updateCompetition.mock.calls[0][0]).toBe('est-1');
    expect(api.updateCompetition.mock.calls[0][1]).toBe('c1');
    expect(api.updateCompetition.mock.calls[0][2]).toMatchObject({
      name: 'Copa Corregida',
      venueEstablishmentIds: ['est-2'],
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('muestra los errores de validación sin llamar a la API', async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'ab' } });
    fireEvent.change(screen.getByLabelText(/^Fases/), { target: { value: '   ' } });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Crear competencia' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Crear competencia' }));

    expect(await screen.findByText(/al menos 3 caracteres/)).toBeTruthy();
    expect(screen.getByText(/al menos una fase/)).toBeTruthy();
    expect(api.createCompetition).not.toHaveBeenCalled();
  });

  it('guarda las fechas en el reloj de la sede, no en el del navegador', async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Copa Nueva' },
    });
    fireEvent.change(screen.getByLabelText(/^Inicio/), {
      target: { value: '2027-04-10T09:00' },
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Crear competencia' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Crear competencia' }));

    await waitFor(() => expect(api.createCompetition).toHaveBeenCalledTimes(1));
    // 09:00 en Bogotá son las 14:00Z, sin importar el reloj de la máquina.
    expect(api.createCompetition.mock.calls[0][1]).toMatchObject({
      startsAt: '2027-04-10T14:00:00.000Z',
    });
  });

  it('no guarda mientras falte la zona horaria de la sede', async () => {
    venueApi.fetchEstablishment.mockReset().mockResolvedValue({
      id: 'est-1',
      name: 'Sede Norte',
      timezone: '',
    });
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Copa Nueva' },
    });
    fireEvent.change(screen.getByLabelText(/^Inicio/), {
      target: { value: '2027-04-10T09:00' },
    });

    expect(await screen.findByText(/reloj de la sede/)).toBeTruthy();
    const submit = screen.getByRole('button', { name: 'Crear competencia' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);

    expect(api.createCompetition).not.toHaveBeenCalled();
  });

  it('conserva los instantes que la persona no tocó cuando la zona llega después', async () => {
    const zone = deferred<{ id: string; name: string; timezone: string }>();
    venueApi.fetchEstablishment.mockReset().mockReturnValue(zone.promise);
    renderDialog({ competition: datedCompetition });

    // La persona escribe solo el inicio mientras la ficha de la sede viaja.
    fireEvent.change(screen.getByLabelText(/^Inicio/), {
      target: { value: '2027-04-10T08:30' },
    });

    await act(async () => {
      zone.resolve({ id: 'est-1', name: 'Sede Norte', timezone: 'America/Bogota' });
      await zone.promise;
    });

    // Fin y cierre se re-expresan en el reloj de la sede conservando su
    // instante; el inicio queda como lo escribió la persona.
    await waitFor(() =>
      expect((screen.getByLabelText(/^Fin/) as HTMLInputElement).value).toBe(
        '2027-04-10T17:00',
      ),
    );
    expect(
      (screen.getByLabelText(/^Cierre de inscripción/) as HTMLInputElement).value,
    ).toBe('2027-04-09T09:00');
    expect((screen.getByLabelText(/^Inicio/) as HTMLInputElement).value).toBe(
      '2027-04-10T08:30',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.updateCompetition).toHaveBeenCalledTimes(1));
    const [, , input] = api.updateCompetition.mock.calls[0];
    expect(input).toMatchObject({
      // 08:30 en Bogotá son las 13:30Z.
      startsAt: '2027-04-10T13:30:00.000Z',
      // Los dos instantes que la persona no tocó no se movieron.
      endsAt: '2027-04-10T22:00:00.000Z',
      registrationClosesAt: '2027-04-09T14:00:00.000Z',
    });
  });

  it('no guarda una hora que el cambio de horario borra en la sede', async () => {
    venueApi.fetchEstablishment.mockReset().mockResolvedValue({
      id: 'est-1',
      name: 'Sede Norte',
      timezone: 'America/New_York',
    });
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), {
      target: { value: 'Copa DST' },
    });
    fireEvent.change(screen.getByLabelText(/^Inicio/), {
      // En Nueva York el 14 de marzo de 2027 el reloj salta de 02:00 a 03:00.
      target: { value: '2027-03-14T02:30' },
    });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Crear competencia' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Crear competencia' }));

    expect(
      await screen.findByText(/no existe en el reloj de la sede/),
    ).toBeTruthy();
    expect(api.createCompetition).not.toHaveBeenCalled();
  });
});
