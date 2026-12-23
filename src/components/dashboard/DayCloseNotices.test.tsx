/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DayCloseNotice } from '../../api/dayCloseNotices';
import { installTransport } from '../../api/testTransport';
import { DayCloseNotices, ownDayCloseNotices } from './DayCloseNotices';

const notice: DayCloseNotice = {
  id: 'close-1',
  date: '2026-12-12',
  establishmentId: 'est-1',
  title: 'Cierre del 2026-12-12',
  body: '12 reservas · 1 no-show · 0 canceladas · $ 450.000',
  url: '/establecimientos/est-1/cierres/2026-12-12',
  createdAt: '2026-12-13T04:05:00.000Z',
};

let transport: ReturnType<typeof installTransport>;

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <p data-testid="location">{`${pathname}${search}`}</p>;
}

function renderSection(
  props: Partial<Parameters<typeof DayCloseNotices>[0]> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/panel/notificaciones']}>
        <DayCloseNotices
          establishmentId="est-1"
          timeZone="America/Bogota"
          canReadNotices
          canOpenShiftDetail
          {...props}
        />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function closeRequests() {
  return transport.requests.filter((request) =>
    request.url?.includes('/day-close-notices'),
  );
}

describe('DayCloseNotices', () => {
  beforeEach(() => {
    transport = installTransport(() => ({
      status: 200,
      data: { items: [notice] },
    }));
  });

  afterEach(() => {
    cleanup();
    transport.restore();
  });

  it('muestra el contenido del cierre y el resumen de la bandeja', async () => {
    renderSection();

    expect(await screen.findByText('Cierre del 2026-12-12')).toBeTruthy();
    expect(
      screen.getByText('12 reservas · 1 no-show · 0 canceladas · $ 450.000'),
    ).toBeTruthy();
    expect(screen.getByTestId('day-close-summary').textContent).toBe(
      '1 cierre recibido',
    );
    expect(screen.getByText(/12 de dic · recibido el/)).toBeTruthy();

    const request = closeRequests().at(-1)!;
    expect(request.url).toBe('/establishments/est-1/day-close-notices');
    expect(request.params).toEqual({ limit: 50 });
  });

  it('abre el detalle de la sede y la fecha del aviso', async () => {
    renderSection();

    fireEvent.click(
      await screen.findByRole('link', { name: /Ver el cierre del 12 de dic/ }),
    );

    expect((await screen.findByTestId('location')).textContent).toBe(
      '/establecimientos/est-1/cierres/2026-12-12',
    );
  });

  it('arma el enlace con la sede activa aunque el aviso traiga otra URL', async () => {
    const external: DayCloseNotice = {
      ...notice,
      url: 'https://evil.test/cierres/2026-12-12',
    };
    transport.setHandler(() => ({ status: 200, data: { items: [external] } }));
    renderSection();

    fireEvent.click(
      await screen.findByRole('link', { name: /Ver el cierre del 12 de dic/ }),
    );

    expect((await screen.findByTestId('location')).textContent).toBe(
      '/establecimientos/est-1/cierres/2026-12-12',
    );
  });

  it('explica cuando la sede no tiene cierres', async () => {
    transport.setHandler(() => ({ status: 200, data: { items: [] } }));
    renderSection();

    expect(
      await screen.findByText(/No hay cierres de día para esta sede/),
    ).toBeTruthy();
    expect(screen.queryByTestId('day-close-summary')).toBeNull();
  });

  it('no pinta avisos de otra sede ni fechas imposibles', async () => {
    transport.setHandler(() => ({
      status: 200,
      data: {
        items: [
          { ...notice, id: 'close-2', establishmentId: 'est-2' },
          { ...notice, id: 'close-3', date: '2026-02-31' },
        ],
      },
    }));
    renderSection();

    expect(
      await screen.findByText(/No hay cierres de día para esta sede/),
    ).toBeTruthy();
    expect(screen.queryByText('Cierre del 2026-12-12')).toBeNull();
    expect(
      screen.queryByRole('link', { name: /Ver el cierre/ }),
    ).toBeNull();
  });

  it('no consulta ni pinta el bloque sin day:close', () => {
    renderSection({ canReadNotices: false });

    expect(screen.queryByText('Cierres del día')).toBeNull();
    expect(closeRequests()).toHaveLength(0);
  });

  it('sin shift:read muestra el cierre pero no ofrece abrir el turno', async () => {
    renderSection({ canOpenShiftDetail: false });

    expect(await screen.findByText('Cierre del 2026-12-12')).toBeTruthy();
    expect(
      screen.getByText('12 reservas · 1 no-show · 0 canceladas · $ 450.000'),
    ).toBeTruthy();
    expect(screen.getByTestId('day-close-summary').textContent).toBe(
      '1 cierre recibido',
    );
    expect(screen.queryByRole('link', { name: /Ver el cierre/ })).toBeNull();
    expect(screen.getByText(/Necesitas el permiso shift:read/)).toBeTruthy();
    expect(closeRequests()).toHaveLength(1);
  });

  it('no consulta el bloque cuando no hay sede activa', () => {
    renderSection({ establishmentId: null });

    expect(screen.queryByText('Cierres del día')).toBeNull();
    expect(closeRequests()).toHaveLength(0);
  });

  it('muestra el error y permite reintentar', async () => {
    transport.setHandler(() => ({
      status: 403,
      data: {
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'Tu membresía no tiene permiso para esta acción.',
      },
    }));
    renderSection();

    expect(
      await screen.findByText(
        'Tu rol no tiene permiso para esta acción. Si crees que es un error, pide que revisen tus permisos en la sede.',
      ),
    ).toBeTruthy();

    transport.setHandler(() => ({ status: 200, data: { items: [notice] } }));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar cierres' }));

    expect(await screen.findByText('Cierre del 2026-12-12')).toBeTruthy();
  });

  it('ordena el filtro por sede y fecha real', () => {
    expect(ownDayCloseNotices([notice], 'est-1')).toEqual([notice]);
    expect(ownDayCloseNotices([notice], 'est-2')).toEqual([]);
    expect(
      ownDayCloseNotices([{ ...notice, date: '12/12/2026' }], 'est-1'),
    ).toEqual([]);
  });
});
