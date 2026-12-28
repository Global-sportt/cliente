/** @vitest-environment jsdom */
import { venueIds } from './mocks/activeVenue.mock';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectEstablishment, useActiveEstablishmentId } from '../../src/dashboard/activeVenue';

function Consumer() {
  const id = useActiveEstablishmentId();
  return <output>{id ?? 'ninguna'}</output>;
}

beforeEach(() => {
  act(() => selectEstablishment(venueIds.first));
});

afterEach(cleanup);

describe('sede activa', () => {
  it('notifica a un consumidor ya montado cuando cambia la sede', () => {
    render(<Consumer />);
    expect(screen.getByText('e1')).toBeTruthy();

    act(() => selectEstablishment(venueIds.second));

    expect(screen.getByText('e2')).toBeTruthy();
  });

  it('comparte la sede elegida entre montajes distintos', () => {
    render(<Consumer />);
    cleanup();

    render(<Consumer />);

    expect(screen.getByText('e1')).toBeTruthy();
  });
});
