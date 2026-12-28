/** @vitest-environment jsdom */
import { makeEditedComment } from './mocks/VenueReviews.mock';
import {
  mine,
  list,
  makeHttp204Response,
  mockSlug,
  mockEstablishmentId,
  makeComment,
  makeHttp404Response,
  makeHttp200Details,
  makeSaveErrors,
  makeRecoverableErrors,
  makeSessionReply,
  makeAuthFailure,
  csrfCookies,
  makeHttp200CsrfToken,
  makeHttp200Saved,
  mockEmail,
  mockPassword,
  makeLateResponses,
  makeVenueReviewInput,
  makeReviewRequest,
} from './mocks/VenueReviews.transport.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { login, logout } from '../../../src/api/client';
import { installTransport, runLateSessionSwitch, runLateSuccessSessionSwitch } from '../../api/mocks/testTransport.mock';
import { saveVenueReview } from '../../../src/api/reviews';
import { PREVIEW_USER } from '../../../src/auth/routePreview';
import { VenueReviews } from '../../../src/components/geo/VenueReviews';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

vi.mock('../../../src/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({ status: initialStateData.status, user: PREVIEW_USER }),
}));

let transport: ReturnType<typeof installTransport>;
let client: QueryClient;

beforeEach(() => {
  document.cookie = csrfCookies.original;
  client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
  transport = installTransport();
});

afterEach(async () => {
  cleanup();
  client.clear();
  transport.setHandler(() => (makeHttp204Response()));
  try {
    await logout();
  } finally {
    transport.restore();
    document.cookie = 'reservas_csrf=; Max-Age=0; path=/';
  }
});

function mount() {
  render(<MemoryRouter><QueryClientProvider client={client}>
    <VenueReviews slug={mockSlug} establishmentId={mockEstablishmentId} ratingAverage={null} ratingCount={0}/>
  </QueryClientProvider></MemoryRouter>);
}

async function publish() {
  mount();
  fireEvent.click(await screen.findByRole('button', {name:'Calificar con 4 estrellas'}));
  fireEvent.change(screen.getByRole('textbox'),makeComment());
  fireEvent.click(screen.getByText('Publicar reseña'));
}

it.each([list, mine])('oculta la función cuando falta GET %s', async missing => {
  transport.setHandler(({url}) => url === missing ? makeHttp404Response() : makeHttp200Details());
  mount();
  await waitFor(() => expect(screen.queryByText('Reseñas')).toBeNull());
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it.each(makeSaveErrors())('conserva la edición tras un PUT con error %s', async error => {
  transport.setHandler(({method}) => {
    if (method !== 'put') return makeHttp200Details();
    return typeof error === 'number' ? {status:error} : {error};
  });
  await publish();
  await screen.findByRole('alert');
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Buena cancha');
  expect(screen.queryByText(/quedó publicada/)).toBeNull();
  if (typeof error === 'number') {
    fireEvent.click(screen.getByRole('button', { name: 'Calificar con 3 estrellas' }));
  } else {
    fireEvent.change(screen.getByRole('textbox'), makeEditedComment());
  }
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(transport.requests.filter(r=>r.method==='put')).toHaveLength(1);
});

it.each(makeRecoverableErrors())('recupera un rechazo %i de autenticación o CSRF y publica una vez', async status => {
  let attempts = 0;
  transport.setHandler(({url,method}) => {
    if (url === '/auth/login' || url === '/auth/refresh') return makeSessionReply(PREVIEW_USER);
    if (url === '/auth/csrf') {
      document.cookie = csrfCookies.updated;
      return makeHttp200CsrfToken();
    }
    if (method !== 'put') return makeHttp200Details();
    if (++attempts === 1) return makeAuthFailure(status);
    return makeHttp200Saved();
  });
  await login(mockEmail,mockPassword);
  await publish();
  await screen.findByText(/quedó publicada/);
  expect(attempts).toBe(2);
  const puts = transport.requests.filter(r=>r.method==='put');
  expect(puts.map(r=>r.url)).toEqual([mine,mine]);
  expect(puts[0].data).toEqual(puts[1].data);
  expect(puts[1].headers.get('X-CSRF-Token')).toBe(status===403?'nuevo':'prueba');
  expect(transport.requests.filter(r=>r.url===(status===401?'/auth/refresh':'/auth/csrf'))).toHaveLength(1);
});

it.each(makeLateResponses())('descarta la respuesta %i de otra sesión sin reenviar la reseña', async status => {
  const call = () => saveVenueReview(mockEstablishmentId,makeVenueReviewInput());
  const target = makeReviewRequest();
  const {error,urls} = status === 200
    ? await runLateSuccessSessionSwitch(transport,call,target)
    : await runLateSessionSwitch(transport,call,target);
  expect(error).toMatchObject({status:401,problem:{code:'SESSION_CHANGED'}});
  expect(urls.filter(url=>url===mine)).toHaveLength(1);
});
