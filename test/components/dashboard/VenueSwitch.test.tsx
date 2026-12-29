/** @vitest-environment jsdom */
import { makeVenues, makeVenues2, makeInput } from './mocks/VenueSwitch.mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  selectEstablishment: vi.fn(),
  context: {
    venues: [] as Array<{ id: string; name: string }>,
    establishmentId: null as string | null,
  },
}));

vi.mock('../../../src/dashboard/activeVenue', () => ({
  selectEstablishment: store.selectEstablishment,
}));
vi.mock('../../../src/dashboard/useVenueContext', () => ({
  useVenueContext: () => store.context,
}));

import { VenueSwitch } from '../../../src/components/dashboard/VenueSwitch';

afterEach(cleanup);

beforeEach(() => {
  store.selectEstablishment.mockReset();
  store.context.venues = [];
  store.context.establishmentId = null;
});

describe('VenueSwitch', () => {
  it('no pinta el selector con una sola sede', () => {
    store.context.venues = makeVenues();
    store.context.establishmentId = 'e1';

    const { container } = render(<VenueSwitch />);

    expect(container.firstChild).toBeNull();
  });

  it('no pinta el selector sin sede activa', () => {
    store.context.venues = makeVenues2();
    store.context.establishmentId = null;

    const { container } = render(<VenueSwitch />);

    expect(container.firstChild).toBeNull();
  });

  it('lista las sedes y cambia la activa', () => {
    store.context.venues = makeVenues2();
    store.context.establishmentId = 'e1';

    render(<VenueSwitch />);

    const select = screen.getByLabelText('Sede') as HTMLSelectElement;
    expect(select.value).toBe('e1');
    expect(screen.getByRole('option', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Sede Sur' })).toBeTruthy();

    fireEvent.change(select, makeInput());

    expect(store.selectEstablishment).toHaveBeenCalledWith('e2');
  });
});
