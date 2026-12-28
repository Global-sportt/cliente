/** @vitest-environment jsdom */
import {
  sampleData,
  makeHttp200Rows,
  makeHttp200Count,
  makeHttp200AmountMinor,
  makeHttp404Response,
  makeCodigoDeCuponInput,
  makeHttp409Message,
  makeCodigoDeCuponInput2,
  makeActiveStatus,
  makePaidStatus,
  makeHttp200Count2,
  makeHttp200Response,
  makeHttp200StatementFeeMinor,
  makeComisionEnPesosColombianosInput,
  makeCases,
} from './mocks/Billing.transport.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { installTransport } from '../../api/mocks/testTransport.mock';
import { BillingPanel } from '../../../src/pages/dashboard/BillingPanel';
import { Campaigns, RenewalCoupon } from '../../../src/pages/dashboard/Campaigns';

it('consulta la cartera y reserva el cupón sin enviar un importe desde el portal', async () => {
  const transport = installTransport(({url}) => {
    if (url === '/admin/billing') return makeHttp200Rows();
    if (url === '/admin/billing/metrics') return makeHttp200Count();
    if (url === '/establishments/sede/subscription/coupon') return makeHttp200AmountMinor();
    return makeHttp404Response();
  });
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  const view = (amount?:string) => <QueryClientProvider client={client}>
    <BillingPanel/>
    <RenewalCoupon venue="sede" amount={amount} refresh={()=>{}}/>
  </QueryClientProvider>;
  try {
    const result = render(view());
    fireEvent.click(screen.getByText('Consultar facturación'));
    await screen.findByText(/sedes de pago activas/);
    fireEvent.click(screen.getByText('Aplicar cupón a la próxima renovación'));
    fireEvent.change(screen.getByLabelText('Código de cupón'), makeCodigoDeCuponInput());
    fireEvent.click(screen.getByText('Reservar cupón'));
    await screen.findByText(/Solicitud enviada/);
    const post = transport.requests.find(r => r.method === 'post' && r.url?.endsWith('/coupon'));
    expect(JSON.parse(post!.data)).toEqual({code:'AHORRA'});
    result.rerender(view(sampleData.viewInput));
    expect(screen.getByText(/44[.]910/).textContent).toContain('Próxima renovación con cupón $ 44.910');
    result.rerender(view());
    expect(screen.queryByText(/44[.]910/)).toBeNull();
  } finally {
    cleanup();
    transport.restore();
    client.clear();
  }
});

it('un cupón rechazado no anuncia un precio ni actualiza el contrato', async () => {
  const transport = installTransport(() => (makeHttp409Message()));
  const client = new QueryClient();
  const refresh = vi.fn();
  try {
    render(<QueryClientProvider client={client}>
      <RenewalCoupon venue="sede" refresh={refresh}/>
    </QueryClientProvider>);
    fireEvent.click(screen.getByText('Aplicar cupón a la próxima renovación'));
    fireEvent.change(screen.getByLabelText('Código de cupón'), makeCodigoDeCuponInput2());
    fireEvent.click(screen.getByText('Reservar cupón'));
    expect((await screen.findByRole('alert')).textContent).toContain('no está disponible');
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
    expect(transport.requests).toHaveLength(1);
  } finally {
    cleanup();
    transport.restore();
    client.clear();
  }
});

it('envía comisiones en COP enteros y campañas limitadas mediante el cliente HTTP', async () => {
  const transport = installTransport(({url}) => {
    if (url === '/admin/billing') return makeActiveStatus();
    if (url === '/admin/billing/one/attempts') return makePaidStatus();
    if (url === '/admin/billing/metrics') return makeHttp200Count2();
    if (url === '/admin/billing/campaigns') return makeHttp200Response();
    if (url === '/admin/billing/attempts/paid1/fee') return makeHttp200StatementFeeMinor();
    return makeHttp404Response();
  });
  const confirm = vi.spyOn(window,'confirm').mockReturnValue(true);
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
  try {
    render(<QueryClientProvider client={client}><BillingPanel/><Campaigns/></QueryClientProvider>);
    fireEvent.click(screen.getByText('Consultar facturación'));
    fireEvent.click(await screen.findByText('Ver intentos y reportar incidencia'));
    fireEvent.click(await screen.findByText('Registrar comisión del extracto'));
    fireEvent.change(screen.getByLabelText('Comisión en pesos colombianos'),makeComisionEnPesosColombianosInput());
    fireEvent.click(screen.getByText('Guardar comisión'));
    await screen.findByText('Comisión guardada.');
    fireEvent.click(screen.getByText('Campañas y cupones'));
    for(const [label,value] of makeCases()){
      fireEvent.change(screen.getByLabelText(label),{target:{value}});
    }
    fireEvent.click(screen.getByText('Crear campaña'));
    await screen.findByText('Campaña creada.');
    const posts=transport.requests.filter(r=>r.method==='post');
    expect(posts.map(r=>r.url)).toEqual(['/admin/billing/attempts/paid1/fee','/admin/billing/campaigns']);
    expect(JSON.parse(posts[0].data)).toEqual({amount:'1200',previous:null});
    expect(JSON.parse(posts[1].data)).toMatchObject({percent:15,maxUses:3,code:'TEST'});
  } finally {
    cleanup();
    confirm.mockRestore();
    transport.restore();
    client.clear();
  }
});
