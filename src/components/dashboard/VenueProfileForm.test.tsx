/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstablishmentDetail } from '../../api/establishments';
import { VenueProfileForm } from './VenueProfileForm';

const api = vi.hoisted(() => ({
  updateEstablishment: vi.fn(),
  rotateTransferKey: vi.fn(),
}));

vi.mock('../../api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/establishments')>();
  return {
    ...actual,
    updateEstablishment: api.updateEstablishment,
    rotateTransferKey: api.rotateTransferKey,
  };
});

function detail(overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    address: 'Calle 1',
    city: 'Cali',
    contactPhone: '3001234567',
    transferKey: 'llave-secreta',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderForm(
  props: Partial<Parameters<typeof VenueProfileForm>[0]> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const data = props.detail ?? detail();
  return render(
    <QueryClientProvider client={client}>
      <VenueProfileForm
        establishmentId="est-1"
        detail={data}
        canEditProfile
        canEditTransferKey={false}
        {...props}
      />
    </QueryClientProvider>,
  );
}

function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

beforeEach(() => {
  api.updateEstablishment.mockReset();
  api.rotateTransferKey.mockReset();
  api.updateEstablishment.mockResolvedValue(detail());
  api.rotateTransferKey.mockResolvedValue(detail());
});

afterEach(cleanup);

describe('editor de datos de la sede', () => {
  it('envía solo el campo que cambió y no reescribe el resto del perfil', async () => {
    renderForm();

    expect(field('Dirección').value).toBe('Calle 1');
    fireEvent.change(field('Dirección'), { target: { value: 'Calle 99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.updateEstablishment).toHaveBeenCalledTimes(1);
    expect(api.updateEstablishment).toHaveBeenCalledWith('est-1', {
      address: 'Calle 99',
    });
    expect(api.rotateTransferKey).not.toHaveBeenCalled();
  });

  it('valida dirección, ciudad y teléfono antes de llamar al API', () => {
    renderForm();

    fireEvent.change(field('Dirección'), { target: { value: '   ' } });
    fireEvent.change(field('Ciudad'), { target: { value: '' } });
    fireEvent.change(field('Teléfono de contacto'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(screen.getByText('La dirección es obligatoria.')).toBeTruthy();
    expect(screen.getByText('La ciudad es obligatoria.')).toBeTruthy();
    expect(
      screen.getByText('El teléfono de contacto es obligatorio.'),
    ).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('sin permiso de llave no la muestra ni la envía', () => {
    renderForm();

    expect(screen.queryByLabelText('Llave de transferencia')).toBeNull();
    expect(screen.getByText(/solo la edita un dueño con permiso/)).toBeTruthy();
    expect(screen.queryByDisplayValue('llave-secreta')).toBeNull();
  });

  it('rota la llave por el endpoint propio sin tocar los datos de contacto', async () => {
    renderForm({ canEditTransferKey: true });

    expect(field('Llave de transferencia').value).toBe('llave-secreta');
    fireEvent.change(field('Llave de transferencia'), {
      target: { value: 'llave-nueva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).toHaveBeenCalledWith('est-1', 'llave-nueva');
    expect(api.updateEstablishment).not.toHaveBeenCalled();
  });

  it('rechaza una llave demasiado corta y limpia con el campo vacío', async () => {
    renderForm({ canEditTransferKey: true });

    fireEvent.change(field('Llave de transferencia'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      screen.getByText('La llave debe tener entre 4 y 120 caracteres.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).not.toHaveBeenCalled();

    fireEvent.change(field('Llave de transferencia'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(
      await screen.findByText('Datos de la sede actualizados.'),
    ).toBeTruthy();
    expect(api.rotateTransferKey).toHaveBeenCalledWith('est-1', null);
  });

  it('no llama al API cuando no hay cambios', () => {
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos de la sede' }));

    expect(screen.getByText('No hay cambios para guardar.')).toBeTruthy();
    expect(api.updateEstablishment).not.toHaveBeenCalled();
    expect(api.rotateTransferKey).not.toHaveBeenCalled();
  });
});
