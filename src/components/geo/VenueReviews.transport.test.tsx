/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { login, logout } from '../../api/client';
import { installTransport, runLateSessionSwitch, runLateSuccessSessionSwitch } from '../../api/testTransport';
import { saveVenueReview } from '../../api/reviews';
import { PREVIEW_USER } from '../../auth/routePreview';
import { VenueReviews } from './VenueReviews';

vi.mock('../../auth/AuthProvider', () => ({
  useOptionalAuth: () => ({ status: 'authenticated', user: PREVIEW_USER }),
}));

const mine = '/me/establishments/est-1/review';
const list = '/public/establishments/norte/reviews';
const details = { canReview: true, review: null, ratingCount: 0, ratingAverage: null };
const saved = { ...details, review: {
  id: 'r', rating: 4, comment: 'Buena cancha', authorName: 'Cliente',
  createdAt: '2026-01-01', updatedAt: '2026-01-01',
} };
let transport: ReturnType<typeof installTransport>;
let client: QueryClient;

beforeEach(() => {
  document.cookie = 'reservas_csrf=prueba; path=/';
  client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
  transport = installTransport();
});

afterEach(async () => {
  cleanup();
  client.clear();
  transport.setHandler(() => ({status:204}));
  try {
    await logout();
  } finally {
    transport.restore();
    document.cookie = 'reservas_csrf=; Max-Age=0; path=/';
  }
});

function mount() {
  render(<MemoryRouter><QueryClientProvider client={client}>
    <VenueReviews slug="norte" establishmentId="est-1" ratingAverage={null} ratingCount={0}/>
  </QueryClientProvider></MemoryRouter>);
}

async function publish() {
  mount();
  fireEvent.click(await screen.findByRole('button', {name:'Calificar con 4 estrellas'}));
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'Buena cancha'}});
  fireEvent.click(screen.getByText('Publicar reseña'));
}

it.each([list, mine])('oculta la función cuando falta GET %s', async missing => {
  transport.setHandler(({url}) => url === missing ? {status:404} : {status:200,data:details});
  mount();
  await waitFor(() => expect(screen.queryByText('Reseñas')).toBeNull());
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it.each([403,404,500,'network','timeout'] as const)('conserva la edición tras un PUT con error %s', async error => {
  transport.setHandler(({method}) => {
    if (method !== 'put') return {status:200,data:details};
    return typeof error === 'number' ? {status:error} : {error};
  });
  await publish();
  await screen.findByRole('alert');
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Buena cancha');
  expect(screen.queryByText(/quedó publicada/)).toBeNull();
  expect(transport.requests.filter(r=>r.method==='put')).toHaveLength(1);
});

it.each([401,403])('recupera un rechazo %i de autenticación o CSRF y publica una vez', async status => {
  const session = {user:PREVIEW_USER,accessToken:'actualizado'};
  let attempts = 0;
  transport.setHandler(({url,method}) => {
    if (url === '/auth/login' || url === '/auth/refresh') return {status:200,data:session};
    if (url === '/auth/csrf') {
      document.cookie = 'reservas_csrf=nuevo; path=/';
      return {status:200,data:{csrfToken:'nuevo'}};
    }
    if (method !== 'put') return {status:200,data:details};
    if (++attempts === 1) return {status,data:{code:status===401?'UNAUTHENTICATED':'CSRF_TOKEN_INVALID'}};
    return {status:200,data:saved};
  });
  await login('cliente@example.test','fixture');
  await publish();
  await screen.findByText(/quedó publicada/);
  expect(attempts).toBe(2);
  const puts = transport.requests.filter(r=>r.method==='put');
  expect(puts.map(r=>r.url)).toEqual([mine,mine]);
  expect(puts[0].data).toEqual(puts[1].data);
  expect(puts[1].headers.get('X-CSRF-Token')).toBe(status===403?'nuevo':'prueba');
  expect(transport.requests.filter(r=>r.url===(status===401?'/auth/refresh':'/auth/csrf'))).toHaveLength(1);
});

it.each([200,401])('descarta la respuesta %i de otra sesión sin reenviar la reseña', async status => {
  const call = () => saveVenueReview('est-1',{rating:4});
  const target = {url:mine,method:'put',data:saved};
  const {error,urls} = status === 200
    ? await runLateSuccessSessionSwitch(transport,call,target)
    : await runLateSessionSwitch(transport,call,target);
  expect(error).toMatchObject({status:401,problem:{code:'SESSION_CHANGED'}});
  expect(urls.filter(url=>url===mine)).toHaveLength(1);
});
