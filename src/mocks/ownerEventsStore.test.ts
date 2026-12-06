/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { findEventConflict, shiftDateKey, validateEventDraft } from './ownerEvents';
import {
  createEvent,
  ensureOwnerEvents,
  listEvents,
  removeEvent,
  resetOwnerEvents,
} from './ownerEventsStore';

const VENUE = 'est-1';
const TODAY = '2026-12-05';

beforeEach(() => {
  resetOwnerEvents();
});

describe('eventos de la sede', () => {
  it('siembra una sola vez por sede', () => {
    ensureOwnerEvents(VENUE, TODAY);
    ensureOwnerEvents(VENUE, TODAY);

    const events = listEvents(VENUE);
    expect(events).toHaveLength(2);
    expect(events[0]?.title).toBe('Torneo relámpago');
    expect(listEvents('otra-sede')).toEqual([]);
  });

  it('crea y elimina un evento', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const created = createEvent({
      establishmentId: VENUE,
      spaceId: null,
      title: '  Clínica de arqueros  ',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '11:00',
      notes: '  Traer guantes.  ',
      kind: 'event',
    });

    expect(created.title).toBe('Clínica de arqueros');
    expect(created.notes).toBe('Traer guantes.');
    expect(listEvents(VENUE)).toHaveLength(3);

    removeEvent(created.id);
    expect(listEvents(VENUE)).toHaveLength(2);
  });

  it('ordena por fecha y hora', () => {
    createEvent({
      establishmentId: VENUE,
      spaceId: null,
      title: 'Tarde',
      date: TODAY,
      startsAt: '18:00',
      endsAt: '19:00',
      notes: '',
      kind: 'event',
    });
    createEvent({
      establishmentId: VENUE,
      spaceId: null,
      title: 'Mañana',
      date: TODAY,
      startsAt: '08:00',
      endsAt: '09:00',
      notes: '',
      kind: 'block',
    });

    expect(listEvents(VENUE).map((event) => event.title)).toEqual(['Mañana', 'Tarde']);
  });
});

describe('reglas de los eventos', () => {
  const draft = {
    spaceId: 'court-1',
    title: 'Torneo',
    date: TODAY,
    startsAt: '18:00',
    endsAt: '20:00',
    notes: '',
    kind: 'event' as const,
  };

  it('valida título, fecha, horas y notas', () => {
    expect(validateEventDraft({ ...draft, title: 'ab' }).title).toBeDefined();
    expect(validateEventDraft({ ...draft, date: '2026-02-31' }).date).toBeDefined();
    expect(validateEventDraft({ ...draft, endsAt: '17:00' }).endsAt).toBeDefined();
    expect(validateEventDraft({ ...draft, notes: 'x'.repeat(161) }).notes).toBeDefined();
    expect(validateEventDraft(draft)).toEqual({});
  });

  it('detecta choques en la misma cancha y con eventos globales', () => {
    const base = {
      id: 'e1',
      establishmentId: VENUE,
      spaceId: 'court-1',
      title: 'Torneo',
      date: TODAY,
      startsAt: '18:00',
      endsAt: '20:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    expect(findEventConflict([base], { ...draft, startsAt: '19:00', endsAt: '21:00' })?.id).toBe('e1');
    expect(
      findEventConflict([base], { ...draft, spaceId: 'court-2', startsAt: '19:00', endsAt: '21:00' }),
    ).toBeNull();
    expect(
      findEventConflict([{ ...base, spaceId: null }], {
        ...draft,
        startsAt: '19:00',
        endsAt: '21:00',
      })?.id,
    ).toBe('e1');
  });

  it('desplaza días sin cruzar mal el mes', () => {
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28');
  });
});
