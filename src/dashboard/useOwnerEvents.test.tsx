/** @vitest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { listEvents, resetOwnerEvents } from '../mocks/ownerEventsStore';
import { useOwnerEvents } from './useOwnerEvents';

beforeEach(() => {
  resetOwnerEvents();
});

describe('useOwnerEvents', () => {
  it('siembra la sede y permite crear y borrar eventos', () => {
    const { result } = renderHook(() => useOwnerEvents('est-1', '2026-12-05'));

    expect(result.current.ready).toBe(true);
    expect(result.current.events).toHaveLength(2);

    act(() => {
      result.current.createEvent({
        establishmentId: 'est-1',
        spaceId: null,
        title: 'Prueba de hook',
        date: '2026-12-05',
        startsAt: '10:00',
        endsAt: '11:00',
        notes: '',
        kind: 'event',
      });
    });

    expect(result.current.events).toHaveLength(3);
    expect(listEvents('est-1').some((event) => event.title === 'Prueba de hook')).toBe(true);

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
    const { result } = renderHook(() => useOwnerEvents('est-1', '2026-12-05'));
    expect(result.current.events).toHaveLength(2);

    const external = {
      id: 'event:externo',
      establishmentId: 'est-1',
      spaceId: null,
      title: 'Evento de otra pestaña',
      date: '2026-12-06',
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-05T10:00:00.000Z',
      updatedAt: '2026-12-05T10:00:00.000Z',
    };
    const key = `globalsport.owner-events.v2.event.${external.id}`;
    window.localStorage.setItem(key, JSON.stringify(external));

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key }));
    });

    expect(result.current.events.map((event) => event.id)).toContain(external.id);
  });
});
