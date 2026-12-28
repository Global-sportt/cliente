/** @vitest-environment jsdom */
import {
  SPORTS,
  VENUES,
  competition,
  datedCompetition,
  mockEstablishmentId,
  makeMockResetResponse,
  makePublishedMockResetResponse,
  makeDraftMockResetResponse,
  makeInput,
  makeInput2,
  makeInput3,
  makeInput4,
  makeInput5,
  makeInput6,
  makeInput7,
  makeMockResetResponse2,
  makeInput8,
  makeIdAndName,
  makeMockResetResponse3,
  makeInput9,
  makeInput10,
} from './mocks/EventoFormDialog.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Competition } from '../../../../src/api/eventos';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const api = vi.hoisted(() => ({
  createCompetition: vi.fn(),
  updateCompetition: vi.fn(),
}));

vi.mock('../../../../src/api/eventos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../src/api/eventos')>();
  return {
    ...actual,
    createCompetition: api.createCompetition,
    updateCompetition: api.updateCompetition,
  };
});

const venueApi = vi.hoisted(() => ({ fetchEstablishment: vi.fn() }));

vi.mock('../../../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../src/api/establishments')>();
  return {
    ...actual,
    fetchEstablishment: venueApi.fetchEstablishment,
  };
});

vi.mock('../../../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ status: initialStateData.status }),
}));

import { ToastProvider } from '../../../../src/components/ToastProvider';
import { EventoFormDialog } from '../../../../src/components/dashboard/eventos/EventoFormDialog';

afterEach(cleanup);

/** Competencia con fechas: los instantes de la API, no horas de pared. */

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
          establishmentId={mockEstablishmentId}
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
  venueApi.fetchEstablishment.mockReset().mockResolvedValue(makeMockResetResponse());
  api.createCompetition.mockReset().mockResolvedValue(makePublishedMockResetResponse());
  api.updateCompetition.mockReset().mockResolvedValue(makeDraftMockResetResponse());
});

describe('EventoFormDialog', () => {
  it('adapta duración y fases al deporte y al tipo', async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput());
    fireEvent.change(screen.getByLabelText(/^Deporte/), makeInput2());

    const duration = screen.getByLabelText(/Duración de partido/) as HTMLInputElement;
    expect(duration.value).toBe('60');

    fireEvent.click(screen.getByRole('button', { name: 'Partido único' }));
    const phases = screen.getByLabelText(/^Fases/) as HTMLInputElement;
    expect(phases.value).toBe('Partido único');
  });

  it('envía las sedes extra autorizadas y el costo en unidades mínimas', async () => {
    api.createCompetition.mockResolvedValue(makePublishedMockResetResponse());
    const { onClose } = renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput());
    fireEvent.change(screen.getByLabelText(/^Costo de inscripción/), makeInput3());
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

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput4());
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

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput5());
    fireEvent.change(screen.getByLabelText(/^Fases/), makeInput6());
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

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput());
    fireEvent.change(screen.getByLabelText(/^Inicio/), makeInput7());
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
    venueApi.fetchEstablishment.mockReset().mockResolvedValue(makeMockResetResponse2());
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput());
    fireEvent.change(screen.getByLabelText(/^Inicio/), makeInput7());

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
    fireEvent.change(screen.getByLabelText(/^Inicio/), makeInput8());

    await act(async () => {
      zone.resolve(makeIdAndName());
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
    venueApi.fetchEstablishment.mockReset().mockResolvedValue(makeMockResetResponse3());
    renderDialog();

    fireEvent.change(screen.getByLabelText(/^Nombre/), makeInput9());
    fireEvent.change(screen.getByLabelText(/^Inicio/), makeInput10());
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
