/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { requestForCurrentSession } from '../../api/client';
import { Campaigns, RenewalCoupon } from './Campaigns';

vi.mock('../../api/client', () => ({ requestForCurrentSession: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

it('reserva el cupón con el código de la sede y espera el precio actualizado de la suscripción', async () => {
  const api = vi.mocked(requestForCurrentSession).mockResolvedValue({ amountMinor:'44910' });
  render(<QueryClientProvider client={new QueryClient()}>
    <RenewalCoupon venue="abc" refresh={vi.fn()}/>
  </QueryClientProvider>);
  fireEvent.click(screen.getByText('Aplicar cupón a la próxima renovación'));
  fireEvent.change(screen.getByLabelText('Código de cupón'), {target:{value:'renueva'}});
  fireEvent.click(screen.getByText('Reservar cupón'));
  expect((await screen.findByRole('status')).textContent).toContain('Solicitud enviada');
  expect(screen.queryByText(/44[.]910/)).toBeNull();
  expect(api).toHaveBeenCalledWith('/establishments/abc/subscription/coupon',
    {method:'POST',data:{code:'RENUEVA'}});
});

it('el Maestro confirma los límites y la vigencia en hora de Colombia', async () => {
  vi.spyOn(window,'confirm').mockReturnValue(true);
  const api = vi.mocked(requestForCurrentSession).mockResolvedValue([]);
  render(<QueryClientProvider client={new QueryClient()}><Campaigns/></QueryClientProvider>);
  fireEvent.click(screen.getByText('Campañas y cupones'));
  for(const [label,value] of [['Código','test'],['Desde','2030-01-01'],['Hasta','2030-01-31'],
    ['Descuento (%)','15'],['Usos totales','3']]){
    fireEvent.change(screen.getByLabelText(label),{target:{value}});
  }
  fireEvent.click(screen.getByText('Crear campaña'));
  expect(await screen.findByText('Campaña creada.')).toBeTruthy();
  expect(api).toHaveBeenCalledWith('/admin/billing/campaigns',{method:'POST',data:expect.objectContaining({
    code:'TEST',startsAt:'2030-01-01T05:00:00.000Z',endsAt:'2030-02-01T04:59:59.999Z',percent:15,maxUses:3,
  })});
});
