/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup,fireEvent, render, screen,waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, requestForCurrentSession } from '../../api/client';
import { BillingPanel, billingCsv } from './BillingPanel';

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, requestForCurrentSession: vi.fn() };
});

afterEach(()=>{cleanup();vi.clearAllMocks();vi.restoreAllMocks();});

const row = {
  id: 'one',
  venue: 'Sede central',
  plan: 'basic',
  status: 'grace',
  end: null,
  grace: null,
  debt: '49900',
  currency: 'COP',
  incident: null,
};

it('protege las celdas CSV con fórmulas y comillas', () => {
  expect(billingCsv([{ ...row, venue: ' =SUM("1")' }])).toContain(`"' =SUM(""1"")"`);
});

it('consulta bajo demanda y registra solo el motivo de la incidencia', async () => {
  const api = vi.mocked(requestForCurrentSession).mockImplementation(async (path) => {
    if (path === '/admin/billing') return { rows: [row], next: null };
    if (path === '/admin/billing/metrics')
      return { history: [], count: 1, debt: '49900', mrr: '49900', arr: '598800' };
    return { rows: [], next: null };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BillingPanel />
    </QueryClientProvider>,
  );
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Consultar facturación'));
  fireEvent.click(await screen.findByText('Ver intentos y reportar incidencia'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'transfer' } });
  fireEvent.click(screen.getByText('Registrar incidencia'));
  await screen.findByText('Incidencia registrada. El saldo se mantiene.');
  expect(api).toHaveBeenCalledWith('/admin/billing/one/incidents', {
    method: 'POST',
    data: { category: 'transfer' },
  });
});

it('mantiene pendiente el registro mientras se relee tras una respuesta incierta', async () => {
  const api = vi.mocked(requestForCurrentSession);
  let releasePortfolio: (() => void) | null = null;
  let portfolioReads = 0;
  api.mockImplementation(async (path) => {
    if (path === '/admin/billing') {
      portfolioReads += 1;
      // La primera lectura es la carga inicial; la segunda es la relectura que
      // dispara la incidencia sin respuesta y se retiene para observarla.
      if (portfolioReads > 1)
        await new Promise<void>((resolve) => {
          releasePortfolio = resolve;
        });
      return { rows: [row], next: null };
    }
    if (path === '/admin/billing/metrics')
      return { history: [], count: 1, debt: '49900', mrr: '49900', arr: '598800' };
    if (path === '/admin/billing/one/incidents')
      throw new ApiError(0, {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'No pudimos conectar con el servidor.',
      });
    return { rows: [], next: null };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BillingPanel />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('Consultar facturación'));
  fireEvent.click(await screen.findByText('Ver intentos y reportar incidencia'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'transfer' } });
  const send = screen.getByText('Registrar incidencia') as HTMLButtonElement;
  fireEvent.click(send);
  await waitFor(() => expect(portfolioReads).toBe(2));
  // Con la relectura en curso el envío sigue pendiente y no se repite.
  expect(send.disabled).toBe(true);
  fireEvent.click(send);
  expect(api.mock.calls.filter(([path]) => path === '/admin/billing/one/incidents')).toHaveLength(1);
  releasePortfolio!();
  await waitFor(() => expect(send.disabled).toBe(false));
  expect(
    await screen.findByText('No se pudo confirmar el registro. Verifica la última incidencia.'),
  ).toBeTruthy();
  expect(portfolioReads).toBe(2);
});

it('bloquea el cierre, la paginación y el propio panel mientras la incidencia está pendiente', async () => {
  const api = vi.mocked(requestForCurrentSession);
  let releaseIncident: (() => void) | null = null;
  api.mockImplementation(async (path) => {
    if (path === '/admin/billing') return { rows: [row], next: 'cursor-2' };
    if (path === '/admin/billing/metrics')
      return { history: [], count: 1, debt: '0', mrr: '0', arr: '0' };
    if (path === '/admin/billing/one/incidents') {
      await new Promise<void>((resolve) => {
        releaseIncident = resolve;
      });
      return {};
    }
    return { rows: [], next: null };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BillingPanel />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('Consultar facturación'));
  fireEvent.click(await screen.findByText('Ver intentos y reportar incidencia'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'transfer' } });
  fireEvent.click(screen.getByText('Registrar incidencia'));
  await waitFor(() => expect(releaseIncident).not.toBeNull());
  const close = () => screen.getByText('Cerrar') as HTMLButtonElement;
  const next = () => screen.getByText('Siguiente página') as HTMLButtonElement;
  const hide = () => screen.getByText('Ocultar facturación') as HTMLButtonElement;
  // Mientras el envío sigue en curso no se desmonta el formulario: al remontarlo
  // se perdería el estado pendiente y otra vez se podría registrar la incidencia.
  expect(close().disabled).toBe(true);
  expect(next().disabled).toBe(true);
  expect(hide().disabled).toBe(true);
  fireEvent.click(close());
  expect(screen.getByText('Registrar incidencia')).toBeTruthy();
  releaseIncident!();
  await screen.findByText('Incidencia registrada. El saldo se mantiene.');
  await waitFor(() => expect(hide().disabled).toBe(false));
  expect(close().disabled).toBe(false);
  expect(next().disabled).toBe(false);
  expect(api.mock.calls.filter(([path]) => path === '/admin/billing/one/incidents')).toHaveLength(1);
});

it('bloquea otro envío si la relectura tras la respuesta incierta tampoco responde', async () => {
  const api = vi.mocked(requestForCurrentSession);
  const offline = new ApiError(0, {
    status: 0,
    code: 'NETWORK_ERROR',
    message: 'No pudimos conectar con el servidor.',
  });
  let portfolioReads = 0;
  api.mockImplementation(async (path) => {
    if (path === '/admin/billing') {
      portfolioReads += 1;
      // 1.ª lectura: carga inicial; 2.ª y 3.ª: relectura y su reintento, que
      // fallan; 4.ª: la que dispara «Releer cartera».
      if (portfolioReads > 1 && portfolioReads < 4) throw offline;
      return { rows: [row], next: null };
    }
    if (path === '/admin/billing/metrics')
      return { history: [], count: 1, debt: '0', mrr: '0', arr: '0' };
    if (path === '/admin/billing/one/incidents') throw offline;
    return { rows: [], next: null };
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}
    >
      <BillingPanel />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('Consultar facturación'));
  fireEvent.click(await screen.findByText('Ver intentos y reportar incidencia'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'transfer' } });
  const send = screen.getByText('Registrar incidencia') as HTMLButtonElement;
  fireEvent.click(send);
  expect(
    await screen.findByText(
      'No se pudo confirmar el registro ni releer la cartera. Revisa la última incidencia antes de reintentar.',
    ),
  ).toBeTruthy();
  // Sin estado confirmado no se repite el POST ni se desmonta el informe.
  expect(send.disabled).toBe(true);
  expect((screen.getByText('Cerrar') as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByText('Ocultar facturación') as HTMLButtonElement).disabled).toBe(true);
  expect(api.mock.calls.filter(([path]) => path === '/admin/billing/one/incidents')).toHaveLength(1);
  fireEvent.click(screen.getByText('Ocultar facturación'));
  expect(screen.getByText('Registrar incidencia')).toBeTruthy();
  fireEvent.click(screen.getByText('Releer cartera'));
  await waitFor(() => expect(send.disabled).toBe(false));
  expect(portfolioReads).toBe(4);
  expect(
    screen.getByText('No se pudo confirmar el registro. Verifica la última incidencia.'),
  ).toBeTruthy();
  expect((screen.getByText('Cerrar') as HTMLButtonElement).disabled).toBe(false);
  expect((screen.getByText('Ocultar facturación') as HTMLButtonElement).disabled).toBe(false);
  expect(screen.queryByText('Releer cartera')).toBeNull();
});

it('distingue pagos sin comisión y solo envía el dato confirmado del extracto',async()=>{
  const api=vi.mocked(requestForCurrentSession).mockImplementation(async path=>{
    if(path==='/admin/billing')return {rows:[{...row,paymentPeriodId:'period-1'}],next:null};
    if(path==='/admin/billing/metrics')return {history:[],debt:'0',count:1,mrr:'0',arr:'0',
      settlement:{gross:'0',net:'0',fees:'0',missing:1}};
    if(path==='/admin/billing/one/attempts')return {rows:[{
      id:'paid1',reference:'r1',status:'paid',currency:'COP',amountMinor:'49900',statementFeeMinor:null,
      createdAt:'2027-01-01',attempt:1,method:'DaviPay',
    }],next:null};
    return {};
  });
  vi.spyOn(window,'confirm').mockReturnValue(true);
  render(<QueryClientProvider client={new QueryClient()}><BillingPanel/></QueryClientProvider>);
  fireEvent.click(screen.getByText('Consultar facturación'));
  expect(await screen.findByText(/Pagos excluidos por falta de comisión 1/)).toBeTruthy();
  expect(screen.getByDisplayValue(/periodId=period-1/)).toBeTruthy();
  fireEvent.click(screen.getByText('Ver intentos y reportar incidencia'));
  fireEvent.click(await screen.findByText('Revisar pago'));
  fireEvent.click(screen.getByText('Posible duplicado'));
  await waitFor(()=>expect(api).toHaveBeenCalledWith('/admin/billing/attempts/paid1/reviews',
    {method:'POST',data:{category:'duplicate'}}));
  fireEvent.click(await screen.findByText('Registrar comisión del extracto'));
  const input=screen.getByLabelText('Comisión en pesos colombianos');
  fireEvent.change(input,{target:{value:'50000'}});
  const save=screen.getByText('Guardar comisión') as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(input,{target:{value:'1200'}});
  fireEvent.click(save);
  await waitFor(()=>expect(api).toHaveBeenCalledWith('/admin/billing/attempts/paid1/fee',
    {method:'POST',data:{amount:'1200',previous:null}}));
});
