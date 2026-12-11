/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  selectEstablishment: vi.fn(),
  context: {
    venues: [] as Array<{ id: string; name: string }>,
    establishmentId: null as string | null,
  },
}));

vi.mock('../../dashboard/activeVenue', () => ({
  selectEstablishment: store.selectEstablishment,
}));
vi.mock('../../dashboard/useVenueContext', () => ({
  useVenueContext: () => store.context,
}));

import { VenueSwitch } from './VenueSwitch';

afterEach(cleanup);

beforeEach(() => {
  store.selectEstablishment.mockReset();
  store.context.venues = [];
  store.context.establishmentId = null;
});

describe('VenueSwitch', () => {
  it('no pinta el selector con una sola sede', () => {
    store.context.venues = [{ id: 'e1', name: 'Sede Norte' }];
    store.context.establishmentId = 'e1';

    const { container } = render(<VenueSwitch />);

    expect(container.firstChild).toBeNull();
  });

  it('no pinta el selector sin sede activa', () => {
    store.context.venues = [
      { id: 'e1', name: 'Sede Norte' },
      { id: 'e2', name: 'Sede Sur' },
    ];
    store.context.establishmentId = null;

    const { container } = render(<VenueSwitch />);

    expect(container.firstChild).toBeNull();
  });

  it('lista las sedes y cambia la activa', () => {
    store.context.venues = [
      { id: 'e1', name: 'Sede Norte' },
      { id: 'e2', name: 'Sede Sur' },
    ];
    store.context.establishmentId = 'e1';

    render(<VenueSwitch />);

    const select = screen.getByLabelText('Sede') as HTMLSelectElement;
    expect(select.value).toBe('e1');
    expect(screen.getByRole('option', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Sede Sur' })).toBeTruthy();

    fireEvent.change(select, { target: { value: 'e2' } });

    expect(store.selectEstablishment).toHaveBeenCalledWith('e2');
  });
});
