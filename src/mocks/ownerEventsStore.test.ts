/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findEventConflict, shiftDateKey, validateEventDraft } from './ownerEvents';
import {
  createEvent,
  ensureOwnerEvents,
  listEvents,
  ownerEventsVersion,
  removeEvent,
  resetOwnerEvents,
} from './ownerEventsStore';

const VENUE = 'est-1';
const TODAY = '2026-12-05';

const draft = (title: string) => ({
  establishmentId: VENUE,
  spaceId: null,
  title,
  date: TODAY,
  startsAt: '09:00',
  endsAt: '10:00',
  notes: '',
  kind: 'event' as const,
});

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

  it('no pisa los eventos que otra pestaña guardó entre lecturas', async () => {
    vi.resetModules();
    const tabA = await import('./ownerEventsStore');
    tabA.resetOwnerEvents();
    tabA.ensureOwnerEvents(VENUE, TODAY);

    vi.resetModules();
    const tabB = await import('./ownerEventsStore');
    tabB.ensureOwnerEvents(VENUE, TODAY);

    tabA.createEvent(draft('Desde la pestaña A'));
    tabB.createEvent(draft('Desde la pestaña B'));

    const titles = tabB.listEvents(VENUE).map((event) => event.title);
    expect(titles).toContain('Desde la pestaña A');
    expect(titles).toContain('Desde la pestaña B');
    expect(titles).toHaveLength(4);
  });

  it('no repite IDs entre pestañas cuando randomUUID no está disponible', async () => {
    let seed = 0;
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        seed += 1;
        bytes.fill(seed);
        return bytes;
      },
    });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);

    try {
      vi.resetModules();
      const tabA = await import('./ownerEventsStore');
      tabA.resetOwnerEvents();
      const first = tabA.createEvent(draft('Desde la pestaña A'));

      vi.resetModules();
      const tabB = await import('./ownerEventsStore');
      tabB.resetOwnerEvents();
      const second = tabB.createEvent(draft('Desde la pestaña B'));

      expect(first.id).not.toBe(second.id);
    } finally {
      now.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('no repite IDs entre pestañas cuando tampoco hay Web Crypto', async () => {
    const realPerformance = globalThis.performance;
    const withTimeOrigin = (timeOrigin: number) =>
      vi.stubGlobal('performance', { timeOrigin, now: () => realPerformance.now() });
    vi.stubGlobal('crypto', undefined);
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);

    try {
      withTimeOrigin(1_000);
      vi.resetModules();
      const tabA = await import('./ownerEventsStore');
      tabA.resetOwnerEvents();
      const first = tabA.createEvent(draft('Desde la pestaña A'));

      withTimeOrigin(2_000);
      vi.resetModules();
      const tabB = await import('./ownerEventsStore');
      tabB.resetOwnerEvents();
      const second = tabB.createEvent(draft('Desde la pestaña B'));

      expect(first.id).not.toBe(second.id);
      expect(first.id).toMatch(/^event:/);
    } finally {
      now.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('refresca los lectores cuando otra pestaña escribe', async () => {
    resetOwnerEvents();
    listEvents(VENUE);
    const versionBefore = ownerEventsVersion();

    vi.resetModules();
    const otherTab = await import('./ownerEventsStore');
    const external = otherTab.createEvent(draft('Evento externo'));

    const key = Object.keys(window.localStorage).find((item) => item.includes(external.id));
    expect(key).toBeDefined();
    window.dispatchEvent(new StorageEvent('storage', { key: key! }));

    expect(listEvents(VENUE).map((event) => event.id)).toContain(external.id);
    // `refresh()` sin `emit()` dejaría los datos al día pero la UI congelada.
    expect(ownerEventsVersion()).toBe(versionBefore + 1);
  });

  it('conserva los eventos que el almacenamiento rechaza guardar', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    try {
      const first = createEvent(draft('Sin cupo A'));
      const second = createEvent(draft('Sin cupo B'));

      expect(listEvents(VENUE).map((event) => event.id)).toEqual(
        expect.arrayContaining([first.id, second.id]),
      );

      removeEvent(first.id);

      const third = createEvent(draft('Sin cupo C'));
      const ids = listEvents(VENUE).map((event) => event.id);
      expect(ids).toContain(second.id);
      expect(ids).toContain(third.id);
      expect(ids).not.toContain(first.id);
    } finally {
      setItem.mockRestore();
    }
  });

  it('no resucita un evento cuya baja el almacenamiento rechaza', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const victim = listEvents(VENUE)[0]!;
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('almacenamiento bloqueado');
    });

    try {
      removeEvent(victim.id);
      expect(listEvents(VENUE).map((event) => event.id)).not.toContain(victim.id);

      // Cualquier operación posterior vuelve a leer el almacenamiento.
      createEvent(draft('Después de la baja'));
      expect(listEvents(VENUE).map((event) => event.id)).not.toContain(victim.id);
    } finally {
      removeItem.mockRestore();
    }
  });

  it('no restaura un evento borrado mientras el almacenamiento no estaba accesible', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const victim = listEvents(VENUE)[0]!;

    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('acceso bloqueado');
    });

    try {
      removeEvent(victim.id);
      expect(listEvents(VENUE).map((event) => event.id)).not.toContain(victim.id);
    } finally {
      blocked.mockRestore();
    }

    // El acceso vuelve: una operación posterior refresca desde el almacenamiento.
    createEvent(draft('Después del bloqueo'));
    expect(listEvents(VENUE).map((event) => event.id)).not.toContain(victim.id);
  });

  it('consolida las altas pendientes cuando el almacenamiento vuelve', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota');
    });

    let created;
    try {
      created = createEvent(draft('Alta pendiente'));
    } finally {
      setItem.mockRestore();
    }

    // Cualquier operación con el almacenamiento disponible reintenta la escritura.
    createEvent(draft('Otra alta'));

    const persisted = window.localStorage.getItem(
      `globalsport.owner-events.v2.event.${created.id}`,
    );
    expect(persisted).not.toBeNull();
    expect(JSON.parse(persisted!).title).toBe('Alta pendiente');
  });

  it('consolida las bajas pendientes cuando el almacenamiento vuelve', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const victim = listEvents(VENUE)[0]!;
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });

    try {
      removeEvent(victim.id);
    } finally {
      removeItem.mockRestore();
    }

    createEvent(draft('Después de la baja pendiente'));

    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.event.${victim.id}`),
    ).toBeNull();
  });

  it('no resucita un evento borrado cuando reaparece el documento v1', () => {
    const legacy = {
      id: 'legacy-1',
      establishmentId: VENUE,
      spaceId: null,
      title: 'Evento v1',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const legacyDoc = JSON.stringify({ events: [legacy], seeded: [] });
    window.localStorage.setItem('globalsport.owner-events.v1', legacyDoc);

    // Una operación fuerza el refresco y, con él, la migración.
    removeEvent('inexistente');
    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-1');

    removeEvent('legacy-1');

    // Una pestaña rezagada reescribe su copia vieja del documento v1.
    window.localStorage.setItem('globalsport.owner-events.v1', legacyDoc);
    removeEvent('otra-inexistente');

    expect(listEvents(VENUE).map((event) => event.id)).not.toContain('legacy-1');
  });

  it('no pierde la v1 cuando la copia falla tras reclamar la migración', () => {
    const legacyDoc = JSON.stringify({
      events: [
        {
          id: 'legacy-1',
          establishmentId: VENUE,
          spaceId: null,
          title: 'Evento v1',
          date: TODAY,
          startsAt: '09:00',
          endsAt: '10:00',
          notes: '',
          kind: 'event',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      seeded: [],
    });
    window.localStorage.setItem('globalsport.owner-events.v1', legacyDoc);

    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      // La marca sí cabe; la copia de los eventos falla por cuota.
      if (String(key).endsWith('.migration')) {
        originalSetItem.call(this, key, value);
        return;
      }
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent('inexistente');
    } finally {
      setItem.mockRestore();
    }

    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('pending');
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).toBe(legacyDoc);
    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-1');

    // Con el almacenamiento recuperado, el siguiente refresco completa la copia.
    removeEvent('otra-inexistente');

    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');
    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-1');
  });

  it('no resucita un evento borrado mientras la migración sigue pendiente', () => {
    const legacyDoc = JSON.stringify({
      events: [
        {
          id: 'legacy-A',
          establishmentId: VENUE,
          spaceId: null,
          title: 'Evento pendiente de copia',
          date: TODAY,
          startsAt: '09:00',
          endsAt: '10:00',
          notes: '',
          kind: 'event',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      seeded: [],
    });
    window.localStorage.setItem('globalsport.owner-events.v1', legacyDoc);

    // La marca entra, pero la copia del evento falla: la migración queda pendiente.
    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (String(key).endsWith('.migration')) {
        originalSetItem.call(this, key, value);
        return;
      }
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent('inexistente');
      // El usuario borra el evento aunque todavía no esté copiado.
      removeEvent('legacy-A');
    } finally {
      setItem.mockRestore();
    }

    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('pending');

    // El siguiente refresco reintenta la migración y no debe copiarlo.
    removeEvent('otra-inexistente');

    expect(listEvents(VENUE).map((event) => event.id)).not.toContain('legacy-A');
    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.event.legacy-A'),
    ).toBeNull();
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');
  });

  it('reintenta la migración pendiente aunque ya existan eventos v2', async () => {
    const legacyEvent = (id: string, title: string) => ({
      id,
      establishmentId: VENUE,
      spaceId: null,
      title,
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({ events: [legacyEvent('legacy-A', 'A'), legacyEvent('legacy-B', 'B')], seeded: [] }),
    );

    // La marca y el primer evento caben; el segundo falla por cuota.
    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      const name = String(key);
      if (name.endsWith('.migration') || name.endsWith('event.legacy-A')) {
        originalSetItem.call(this, key, value);
        return;
      }
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent('inexistente');
    } finally {
      setItem.mockRestore();
    }

    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('pending');
    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.event.legacy-A'),
    ).not.toBeNull();
    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.event.legacy-B'),
    ).toBeNull();

    // Una pestaña nueva ve solo A en v2: debe reintentar y recuperar B.
    vi.resetModules();
    const reloaded = await import('./ownerEventsStore');

    expect(reloaded.listEvents(VENUE).map((event) => event.id).sort()).toEqual([
      'legacy-A',
      'legacy-B',
    ]);
    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.event.legacy-B'),
    ).not.toBeNull();
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');
  });

  it('persiste la baja de un evento que solo estaba en la v1', async () => {
    const legacyEvent = (id: string, title: string) => ({
      id,
      establishmentId: VENUE,
      spaceId: null,
      title,
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({ events: [legacyEvent('legacy-A', 'A'), legacyEvent('legacy-B', 'B')], seeded: [] }),
    );

    // Copia parcial: A entra, B no cabe.
    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      const name = String(key);
      if (
        name.endsWith('.migration') ||
        name.includes('.removed.') ||
        name.endsWith('event.legacy-A')
      ) {
        originalSetItem.call(this, key, value);
        return;
      }
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent('inexistente');
      // B solo existe en la v1: la baja tiene que persistirse igualmente.
      expect(removeEvent('legacy-B')).toBe(true);
    } finally {
      setItem.mockRestore();
    }

    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.removed.legacy-B'),
    ).not.toBeNull();

    // Otra pestaña, con espacio de sobra, no debe resucitar B.
    vi.resetModules();
    const reloaded = await import('./ownerEventsStore');

    expect(reloaded.listEvents(VENUE).map((event) => event.id)).toEqual(['legacy-A']);
    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.event.legacy-B'),
    ).toBeNull();
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('informa que la baja no es persistente cuando la marca tampoco cabe', async () => {
    const legacyEvent = (id: string) => ({
      id,
      establishmentId: VENUE,
      spaceId: null,
      title: id,
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({ events: [legacyEvent('legacy-A'), legacyEvent('legacy-B')], seeded: [] }),
    );

    // Solo cabe la marca de migración y el primer evento: ni B ni su baja.
    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      const name = String(key);
      if (name.endsWith('.migration') || name.endsWith('event.legacy-A')) {
        originalSetItem.call(this, key, value);
        return;
      }
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent('inexistente');
      expect(removeEvent('legacy-B')).toBe(false);
    } finally {
      setItem.mockRestore();
    }

    // Sin marca persistida el borrado no es durable: al recuperar espacio otra
    // instancia vuelve a migrar B. El calendario ya avisó de que no se guardó.
    vi.resetModules();
    const reloaded = await import('./ownerEventsStore');

    expect(reloaded.listEvents(VENUE).map((event) => event.id).sort()).toEqual([
      'legacy-A',
      'legacy-B',
    ]);
  });

  it('copia los eventos nuevos de un documento v1 que aparece tras migrar', () => {
    // Migración inicial sin documento v1: queda marcada como hecha.
    removeEvent('inexistente');
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');

    // Una pestaña antigua escribe un documento v1 nuevo después de migrar.
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({
        events: [
          {
            id: 'legacy-nuevo',
            establishmentId: VENUE,
            spaceId: null,
            title: 'Evento de una pestaña v1',
            date: TODAY,
            startsAt: '09:00',
            endsAt: '10:00',
            notes: '',
            kind: 'event',
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        seeded: [],
      }),
    );

    removeEvent('otra-inexistente');

    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-nuevo');
    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.event.legacy-nuevo'),
    ).not.toBeNull();
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('procesa un documento v1 tardío aunque ya haya eventos v2', () => {
    ensureOwnerEvents(VENUE, TODAY);
    expect(listEvents(VENUE).length).toBeGreaterThan(0);
    const initialIds = listEvents(VENUE).map((event) => event.id);
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');

    // Una pestaña antigua escribe su documento después de la migración.
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({
        events: [
          {
            id: 'legacy-tardia',
            establishmentId: VENUE,
            spaceId: null,
            title: 'Evento tardío',
            date: TODAY,
            startsAt: '09:00',
            endsAt: '10:00',
            notes: '',
            kind: 'event',
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        seeded: [],
      }),
    );

    createEvent(draft('Propio de la v2'));

    const created = listEvents(VENUE).find((event) => event.title === 'Propio de la v2')!;
    expect(listEvents(VENUE).map((event) => event.id).sort()).toEqual(
      [...initialIds, 'legacy-tardia', created.id].sort(),
    );
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('conserva la v1 y recoge una escritura posterior sin perderla', () => {
    removeEvent('inexistente');

    const legacyEvent = (id: string, start: string) => ({
      id,
      establishmentId: VENUE,
      spaceId: null,
      title: id,
      date: TODAY,
      startsAt: start,
      endsAt: '23:00',
      notes: '',
      kind: 'event',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const docAB = JSON.stringify({
      events: [legacyEvent('legacy-A', '09:00'), legacyEvent('legacy-B', '10:00')],
      seeded: [],
    });
    const docABC = JSON.stringify({
      events: [
        legacyEvent('legacy-A', '09:00'),
        legacyEvent('legacy-B', '10:00'),
        legacyEvent('legacy-C', '11:00'),
      ],
      seeded: [],
    });
    window.localStorage.setItem('globalsport.owner-events.v1', docAB);

    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      originalSetItem.call(this, key, value);
      // Una pestaña v1 escribe justo cuando se copia el último evento del documento.
      if (String(key).endsWith('event.legacy-B')) {
        originalSetItem.call(this, 'globalsport.owner-events.v1', docABC);
      }
    });

    try {
      removeEvent('otra-inexistente');
    } finally {
      setItem.mockRestore();
    }

    // El documento cambió: se conserva y el siguiente refresco copia C.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).toBe(docABC);

    removeEvent('y-otra');

    expect(listEvents(VENUE).map((event) => event.id).sort()).toEqual([
      'legacy-A',
      'legacy-B',
      'legacy-C',
    ]);
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('conserva los eventos de una v1 tardía si la copia falla', () => {
    removeEvent('inexistente');
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({
        events: [
          {
            id: 'legacy-A',
            establishmentId: VENUE,
            spaceId: null,
            title: 'A',
            date: TODAY,
            startsAt: '09:00',
            endsAt: '10:00',
            notes: '',
            kind: 'event',
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
          {
            id: 'legacy-B',
            establishmentId: VENUE,
            spaceId: null,
            title: 'B',
            date: TODAY,
            startsAt: '11:00',
            endsAt: '12:00',
            notes: '',
            kind: 'event',
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        seeded: [],
      }),
    );

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent('otra-inexistente');
      // Aunque no se pueda copiar, los eventos siguen visibles y la v1 intacta.
      expect(listEvents(VENUE).map((event) => event.id).sort()).toEqual([
        'legacy-A',
        'legacy-B',
      ]);
    } finally {
      setItem.mockRestore();
    }

    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('exige la marca persistida para dar la baja por durable', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const victim = listEvents(VENUE)[0]!;

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    try {
      expect(removeEvent(victim.id)).toBe(false);
    } finally {
      setItem.mockRestore();
    }

    // Sin marca, una pestaña con un documento v1 podría reintroducirlo.
    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.event.${victim.id}`),
    ).toBeNull();
  });

  it('no reescribe los pendientes cuando otra pestaña vacía el almacenamiento', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    let created;
    try {
      created = createEvent(draft('Alta pendiente'));
    } finally {
      setItem.mockRestore();
    }

    // Otra pestaña vacía el almacenamiento y avisa con `key: null`.
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));

    expect(listEvents(VENUE).map((event) => event.id)).not.toContain(created.id);
    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.event.${created.id}`),
    ).toBeNull();
  });

  it('reintenta la marca de baja que no se pudo guardar', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const victim = listEvents(VENUE)[0]!;

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    try {
      expect(removeEvent(victim.id)).toBe(false);
    } finally {
      setItem.mockRestore();
    }

    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.removed.${victim.id}`),
    ).toBeNull();

    // Con espacio de nuevo, cualquier refresco persiste la marca pendiente.
    createEvent(draft('Después de la baja'));

    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.removed.${victim.id}`),
    ).not.toBeNull();
  });

  it('copia el documento v1 a una clave por evento y lo conserva', async () => {
    const legacyEvent = {
      id: 'legacy-1',
      establishmentId: VENUE,
      spaceId: null,
      title: 'Evento v1',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    window.localStorage.setItem(
      'globalsport.owner-events.v1',
      JSON.stringify({ events: [legacyEvent], seeded: [VENUE] }),
    );

    vi.resetModules();
    const migrated = await import('./ownerEventsStore');

    expect(migrated.listEvents(VENUE).map((event) => event.id)).toEqual(['legacy-1']);
    expect(migrated.isOwnerEventsSeeded(VENUE)).toBe(true);
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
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
