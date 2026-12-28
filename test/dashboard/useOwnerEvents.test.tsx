/** @vitest-environment jsdom */
import {
  mockUseOwnerEvents,
  mockUseOwnerEvents2,
  makeEventInput,
  mockId,
  mockTitle,
  mockDate,
  mockStartsAt,
  mockEndsAt,
  mockCreatedAt,
} from './mocks/useOwnerEvents.mock';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { listEvents, resetOwnerEvents } from '../../src/mocks/ownerEventsStore';
import { useOwnerEvents } from '../../src/dashboard/useOwnerEvents';

beforeEach(() => {
  resetOwnerEvents();
});

describe('useOwnerEvents', () => {
  it('siembra la sede y permite crear y borrar eventos', () => {
    const { result } = renderHook(() => useOwnerEvents(mockUseOwnerEvents, mockUseOwnerEvents2));

    expect(result.current.ready).toBe(true);
    expect(result.current.events).toHaveLength(2);

    act(() => {
      result.current.createEvent(makeEventInput());
    });

    expect(result.current.events).toHaveLength(3);
    expect(listEvents(mockUseOwnerEvents).some((event) => event.title === 'Prueba de hook')).toBe(true);

    const created = result.current.events.find((event) => event.title === 'Prueba de hook');
    act(() => {
      result.current.removeEvent(created!.id);
    });

    expect(result.current.events).toHaveLength(2);
  });

  it('sin sede no siembra ni devuelve eventos', () => {
    const { result } = renderHook(() => useOwnerEvents(null, null));

    expect(result.current.ready).toBe(false);
    expect(result.current.events).toEqual([]);
  });

  it('actualiza la lista cuando otra pestaña escribe y llega el evento storage', () => {
    const { result } = renderHook(() => useOwnerEvents(mockUseOwnerEvents, mockUseOwnerEvents2));
    expect(result.current.events).toHaveLength(2);

    const external = {
      id: mockId,
      establishmentId: mockUseOwnerEvents,
      spaceId: null,
      title: mockTitle,
      date: mockDate,
      startsAt: mockStartsAt,
      endsAt: mockEndsAt,
      notes: '',
      kind: 'event' as const,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    };
    const key = `globalsport.owner-events.v2.event.${external.id}`;
    window.localStorage.setItem(key, JSON.stringify(external));

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key }));
    });

    expect(result.current.events.map((event) => event.id)).toContain(external.id);
  });
});
