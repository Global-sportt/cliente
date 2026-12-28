/** @vitest-environment jsdom */
import { mockEstablishmentId } from './mocks/ReportVisuals.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportRecaudoCue, ShiftCloseHero } from '../../../../src/components/dashboard/reports/ReportVisuals';

afterEach(cleanup);

describe('ReportVisuals', () => {
  it('enlaza el recaudo de la sede', () => {
    render(
      <MemoryRouter>
        <ReportRecaudoCue establishmentId={mockEstablishmentId} />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: /Recaudo de la sede/ });
    expect(link.getAttribute('href')).toBe('/panel/est-1/recaudo');
    expect(screen.getByText('Movimientos y exportación del periodo')).toBeTruthy();
  });

  it('pinta el cierre de turno sin fecha local', () => {
    render(
      <ShiftCloseHero
        today={null}
        closed={false}
        pending={false}
        disabled={false}
        onToggle={vi.fn()}
      />,
    );

    expect(screen.getByText(/Arqueo del día en la sede: fecha local/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cerrar turno de hoy' })).toBeTruthy();
  });
});
