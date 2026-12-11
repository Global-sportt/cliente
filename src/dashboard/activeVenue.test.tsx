/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectEstablishment, useActiveEstablishmentId } from './activeVenue';

function Consumer() {
  const id = useActiveEstablishmentId();
  return <output>{id ?? 'ninguna'}</output>;
}

beforeEach(() => {
  act(() => selectEstablishment('e1'));
});

afterEach(cleanup);

describe('sede activa', () => {
  it('notifica a un consumidor ya montado cuando cambia la sede', () => {
    render(<Consumer />);
    expect(screen.getByText('e1')).toBeTruthy();

    act(() => selectEstablishment('e2'));

    expect(screen.getByText('e2')).toBeTruthy();
  });

  it('comparte la sede elegida entre montajes distintos', () => {
    render(<Consumer />);
    cleanup();

    render(<Consumer />);

    expect(screen.getByText('e1')).toBeTruthy();
  });
});
