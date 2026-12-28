/** @vitest-environment jsdom */
import {
  makeMockedResponse,
  makeCodigoDeCuponInput,
  makeNetworkErrorError,
  makeCouponUnavailableError,
  makeCases,
} from './mocks/Campaigns.mock';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, requestForCurrentSession } from '../../../src/api/client';
import { Campaigns, RenewalCoupon } from '../../../src/pages/dashboard/Campaigns';

vi.mock('../../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/client')>();
  return { ...actual, requestForCurrentSession: vi.fn() };
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

it('reserva el cupón con el código de la sede y espera el precio actualizado de la suscripción', async () => {
  const api = vi.mocked(requestForCurrentSession).mockResolvedValue(makeMockedResponse());
  render(<QueryClientProvider client={new QueryClient()}>
    <RenewalCoupon venue="abc" refresh={vi.fn()}/>
  </QueryClientProvider>);
  fireEvent.click(screen.getByText('Aplicar cupón a la próxima renovación'));
  fireEvent.change(screen.getByLabelText('Código de cupón'), makeCodigoDeCuponInput());
  fireEvent.click(screen.getByText('Reservar cupón'));
  expect((await screen.findByRole('status')).textContent).toContain('Solicitud enviada');
  expect(screen.queryByText(/44[.]910/)).toBeNull();
  expect(api).toHaveBeenCalledWith('/establishments/abc/subscription/coupon',
    {method:'POST',data:{code:'RENUEVA'}});
});

it('ante un fallo de red espera la nueva lectura de la suscripción antes de permitir otro intento', async () => {
  vi.mocked(requestForCurrentSession).mockRejectedValue(
    new ApiError(0, makeNetworkErrorError()),
  );
  let release!: () => void;
  const refresh = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
  render(<QueryClientProvider client={new QueryClient()}>
    <RenewalCoupon venue="abc" refresh={refresh}/>
  </QueryClientProvider>);
  fireEvent.click(screen.getByText('Aplicar cupón a la próxima renovación'));
  fireEvent.change(screen.getByLabelText('Código de cupón'), makeCodigoDeCuponInput());
  const submit = screen.getByRole('button', {name:'Reservar cupón'}) as HTMLButtonElement;
  fireEvent.click(submit);

  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(submit.disabled).toBe(true);
  expect(screen.queryByText(/no está disponible/)).toBeNull();

  release();
  expect((await screen.findByRole('alert')).textContent).toContain('No recibimos la respuesta del proveedor');
  await waitFor(() => expect(submit.disabled).toBe(false));
});

it('un 409 sigue siendo un rechazo confirmado del cupón', async () => {
  vi.mocked(requestForCurrentSession).mockRejectedValue(
    new ApiError(409, makeCouponUnavailableError()),
  );
  const refresh = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}>
    <RenewalCoupon venue="abc" refresh={refresh}/>
  </QueryClientProvider>);
  fireEvent.click(screen.getByText('Aplicar cupón a la próxima renovación'));
  fireEvent.change(screen.getByLabelText('Código de cupón'), makeCodigoDeCuponInput());
  fireEvent.click(screen.getByRole('button', {name:'Reservar cupón'}));

  expect((await screen.findByRole('alert')).textContent).toContain('El cupón no está disponible para esta renovación');
  expect(refresh).not.toHaveBeenCalled();
});

it('el Maestro confirma los límites y la vigencia en hora de Colombia', async () => {
  vi.spyOn(window,'confirm').mockReturnValue(true);
  const api = vi.mocked(requestForCurrentSession).mockResolvedValue([]);
  render(<QueryClientProvider client={new QueryClient()}><Campaigns/></QueryClientProvider>);
  fireEvent.click(screen.getByText('Campañas y cupones'));
  for(const [label,value] of makeCases()){
    fireEvent.change(screen.getByLabelText(label),{target:{value}});
  }
  fireEvent.click(screen.getByText('Crear campaña'));
  expect(await screen.findByText('Campaña creada.')).toBeTruthy();
  expect(api).toHaveBeenCalledWith('/admin/billing/campaigns',{method:'POST',data:expect.objectContaining({
    code:'TEST',startsAt:'2030-01-01T05:00:00.000Z',endsAt:'2030-02-01T04:59:59.999Z',percent:15,maxUses:3,
  })});
});
