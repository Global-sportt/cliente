/** @vitest-environment jsdom */
import {
  sampleData,
  VENUE,
  TODAY,
  draft,
  makeEventInput,
  makeEventInput2,
  makeEventInput3,
  mockLegacyId,
  mockTitle,
  mockStartsAt,
  mockEndsAt,
  mockCreatedAt,
  mockSetItem,
  makeEventsAndSeeded,
  makeEventsAndSeeded2,
  makeEventsAndSeeded3,
  makeEventsAndSeeded4,
  mockEndsAt2,
  makeEventsAndSeeded5,
  makeStorageEvent,
  mockSpaceId,
  mockTitle2,
  mockStartsAt2,
  mockEndsAt3,
  makeEventDraft,
  makeValidateEventDraft,
  makeValidateEventDraft2,
  makeValidateEventDraft3,
  makeLongInput,
  mockId,
  makeFindEventConflict,
  makeFindEventConflict2,
  makeFindEventConflict3,
  mockShiftDateKey,
  mockShiftDateKey2,
} from './mocks/ownerEventsStore.mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findEventConflict, shiftDateKey, validateEventDraft } from '../../src/mocks/ownerEvents';
import {
  createEvent,
  ensureOwnerEvents,
  listEvents,
  ownerEventsVersion,
  removeEvent,
  resetOwnerEvents,
} from '../../src/mocks/ownerEventsStore';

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
    expect(listEvents(sampleData.otraSede)).toEqual([]);
  });

  it('crea y elimina un evento', () => {
    ensureOwnerEvents(VENUE, TODAY);
    const created = createEvent(makeEventInput());

    expect(created.title).toBe('Clínica de arqueros');
    expect(created.notes).toBe('Traer guantes.');
    expect(listEvents(VENUE)).toHaveLength(3);

    removeEvent(created.id);
    expect(listEvents(VENUE)).toHaveLength(2);
  });

  it('ordena por fecha y hora', () => {
    createEvent(makeEventInput2());
    createEvent(makeEventInput3());

    expect(listEvents(VENUE).map((event) => event.title)).toEqual(['Mañana', 'Tarde']);
  });

  it('no pisa los eventos que otra pestaña guardó entre lecturas', async () => {
    vi.resetModules();
    const tabA = await import('../../src/mocks/ownerEventsStore');
    tabA.resetOwnerEvents();
    tabA.ensureOwnerEvents(VENUE, TODAY);

    vi.resetModules();
    const tabB = await import('../../src/mocks/ownerEventsStore');
    tabB.ensureOwnerEvents(VENUE, TODAY);

    tabA.createEvent(draft(sampleData.desdeLaPestanaA));
    tabB.createEvent(draft(sampleData.desdeLaPestanaB));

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
    const now = vi.spyOn(Date, 'now').mockReturnValue(sampleData.response);

    try {
      vi.resetModules();
      const tabA = await import('../../src/mocks/ownerEventsStore');
      tabA.resetOwnerEvents();
      const first = tabA.createEvent(draft(sampleData.desdeLaPestanaA));

      vi.resetModules();
      const tabB = await import('../../src/mocks/ownerEventsStore');
      tabB.resetOwnerEvents();
      const second = tabB.createEvent(draft(sampleData.desdeLaPestanaB));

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
    const now = vi.spyOn(Date, 'now').mockReturnValue(sampleData.response);

    try {
      withTimeOrigin(sampleData.withTimeOriginValue);
      vi.resetModules();
      const tabA = await import('../../src/mocks/ownerEventsStore');
      tabA.resetOwnerEvents();
      const first = tabA.createEvent(draft(sampleData.desdeLaPestanaA));

      withTimeOrigin(sampleData.withTimeOriginValue2);
      vi.resetModules();
      const tabB = await import('../../src/mocks/ownerEventsStore');
      tabB.resetOwnerEvents();
      const second = tabB.createEvent(draft(sampleData.desdeLaPestanaB));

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
    const otherTab = await import('../../src/mocks/ownerEventsStore');
    const external = otherTab.createEvent(draft(sampleData.eventoExterno));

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
      const first = createEvent(draft(sampleData.sinCupoA));
      const second = createEvent(draft(sampleData.sinCupoB));

      expect(listEvents(VENUE).map((event) => event.id)).toEqual(
        expect.arrayContaining([first.id, second.id]),
      );

      removeEvent(first.id);

      const third = createEvent(draft(sampleData.sinCupoC));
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
      createEvent(draft(sampleData.despuesDeLaBaja));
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
    createEvent(draft(sampleData.despuesDelBloqueo));
    expect(listEvents(VENUE).map((event) => event.id)).not.toContain(victim.id);
  });

  it('consolida las altas pendientes cuando el almacenamiento vuelve', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota');
    });

    let created;
    try {
      created = createEvent(draft(sampleData.altaPendiente));
    } finally {
      setItem.mockRestore();
    }

    // Cualquier operación con el almacenamiento disponible reintenta la escritura.
    createEvent(draft(sampleData.otraAlta));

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

    createEvent(draft(sampleData.despuesDeLaBajaPendiente));

    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.event.${victim.id}`),
    ).toBeNull();
  });

  it('no resucita un evento borrado cuando reaparece el documento v1', () => {
    const legacy = {
      id: mockLegacyId,
      establishmentId: VENUE,
      spaceId: null,
      title: mockTitle,
      date: TODAY,
      startsAt: mockStartsAt,
      endsAt: mockEndsAt,
      notes: '',
      kind: 'event' as const,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    };
    const legacyDoc = JSON.stringify({ events: [legacy], seeded: [] });
    window.localStorage.setItem(mockSetItem, legacyDoc);

    // Una operación fuerza el refresco y, con él, la migración.
    removeEvent(sampleData.inexistente);
    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-1');

    removeEvent(mockLegacyId);

    // Una pestaña rezagada reescribe su copia vieja del documento v1.
    window.localStorage.setItem(mockSetItem, legacyDoc);
    removeEvent(sampleData.otraInexistente);

    expect(listEvents(VENUE).map((event) => event.id)).not.toContain('legacy-1');
  });

  it('no pierde la v1 cuando la copia falla tras reclamar la migración', () => {
    const legacyDoc = JSON.stringify(makeEventsAndSeeded());
    window.localStorage.setItem(mockSetItem, legacyDoc);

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
      removeEvent(sampleData.inexistente);
    } finally {
      setItem.mockRestore();
    }

    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('pending');
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).toBe(legacyDoc);
    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-1');

    // Con el almacenamiento recuperado, el siguiente refresco completa la copia.
    removeEvent(sampleData.otraInexistente);

    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');
    expect(listEvents(VENUE).map((event) => event.id)).toContain('legacy-1');
  });

  it('no resucita un evento borrado mientras la migración sigue pendiente', () => {
    const legacyDoc = JSON.stringify(makeEventsAndSeeded2());
    window.localStorage.setItem(mockSetItem, legacyDoc);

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
      removeEvent(sampleData.inexistente);
      // El usuario borra el evento aunque todavía no esté copiado.
      removeEvent(sampleData.legacyA);
    } finally {
      setItem.mockRestore();
    }

    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('pending');

    // El siguiente refresco reintenta la migración y no debe copiarlo.
    removeEvent(sampleData.otraInexistente);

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
      startsAt: mockStartsAt,
      endsAt: mockEndsAt,
      notes: '',
      kind: sampleData.kind,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    });
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify({ events: [legacyEvent(sampleData.legacyA, sampleData.a), legacyEvent(sampleData.legacyB, sampleData.b)], seeded: [] }),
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
      removeEvent(sampleData.inexistente);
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
    const reloaded = await import('../../src/mocks/ownerEventsStore');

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
      startsAt: mockStartsAt,
      endsAt: mockEndsAt,
      notes: '',
      kind: sampleData.kind,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    });
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify({ events: [legacyEvent(sampleData.legacyA, sampleData.a), legacyEvent(sampleData.legacyB, sampleData.b)], seeded: [] }),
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
      removeEvent(sampleData.inexistente);
      // B solo existe en la v1: la baja tiene que persistirse igualmente.
      expect(removeEvent(sampleData.legacyB)).toBe(true);
    } finally {
      setItem.mockRestore();
    }

    expect(
      window.localStorage.getItem('globalsport.owner-events.v2.removed.legacy-B'),
    ).not.toBeNull();

    // Otra pestaña, con espacio de sobra, no debe resucitar B.
    vi.resetModules();
    const reloaded = await import('../../src/mocks/ownerEventsStore');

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
      startsAt: mockStartsAt,
      endsAt: mockEndsAt,
      notes: '',
      kind: sampleData.kind,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    });
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify({ events: [legacyEvent(sampleData.legacyA), legacyEvent(sampleData.legacyB)], seeded: [] }),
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
      removeEvent(sampleData.inexistente);
      expect(removeEvent(sampleData.legacyB)).toBe(false);
    } finally {
      setItem.mockRestore();
    }

    // Sin marca persistida el borrado no es durable: al recuperar espacio otra
    // instancia vuelve a migrar B. El calendario ya avisó de que no se guardó.
    vi.resetModules();
    const reloaded = await import('../../src/mocks/ownerEventsStore');

    expect(reloaded.listEvents(VENUE).map((event) => event.id).sort()).toEqual([
      'legacy-A',
      'legacy-B',
    ]);
  });

  it('copia los eventos nuevos de un documento v1 que aparece tras migrar', () => {
    // Migración inicial sin documento v1: queda marcada como hecha.
    removeEvent(sampleData.inexistente);
    expect(window.localStorage.getItem('globalsport.owner-events.v2.migration')).toBe('done');

    // Una pestaña antigua escribe un documento v1 nuevo después de migrar.
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify(makeEventsAndSeeded3()),
    );

    removeEvent(sampleData.otraInexistente);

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
      mockSetItem,
      JSON.stringify(makeEventsAndSeeded4()),
    );

    createEvent(draft(sampleData.propioDeLaV2));

    const created = listEvents(VENUE).find((event) => event.title === 'Propio de la v2')!;
    expect(listEvents(VENUE).map((event) => event.id).sort()).toEqual(
      [...initialIds, 'legacy-tardia', created.id].sort(),
    );
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('conserva la v1 y recoge una escritura posterior sin perderla', () => {
    removeEvent(sampleData.inexistente);

    const legacyEvent = (id: string, start: string) => ({
      id,
      establishmentId: VENUE,
      spaceId: null,
      title: id,
      date: TODAY,
      startsAt: start,
      endsAt: mockEndsAt2,
      notes: '',
      kind: sampleData.kind,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    });
    const docAB = JSON.stringify({
      events: [legacyEvent(sampleData.legacyA, sampleData.time), legacyEvent(sampleData.legacyB, sampleData.time2)],
      seeded: [],
    });
    const docABC = JSON.stringify({
      events: [
        legacyEvent(sampleData.legacyA, sampleData.time),
        legacyEvent(sampleData.legacyB, sampleData.time2),
        legacyEvent(sampleData.legacyC, sampleData.time3),
      ],
      seeded: [],
    });
    window.localStorage.setItem(mockSetItem, docAB);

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
      removeEvent(sampleData.otraInexistente);
    } finally {
      setItem.mockRestore();
    }

    // El documento cambió: se conserva y el siguiente refresco copia C.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).toBe(docABC);

    removeEvent(sampleData.yOtra);

    expect(listEvents(VENUE).map((event) => event.id).sort()).toEqual([
      'legacy-A',
      'legacy-B',
      'legacy-C',
    ]);
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });

  it('conserva los eventos de una v1 tardía si la copia falla', () => {
    removeEvent(sampleData.inexistente);
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify(makeEventsAndSeeded5()),
    );

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    try {
      removeEvent(sampleData.otraInexistente);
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
      created = createEvent(draft(sampleData.altaPendiente));
    } finally {
      setItem.mockRestore();
    }

    // Otra pestaña vacía el almacenamiento y avisa con `key: null`.
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', makeStorageEvent()));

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
    createEvent(draft(sampleData.despuesDeLaBaja));

    expect(
      window.localStorage.getItem(`globalsport.owner-events.v2.removed.${victim.id}`),
    ).not.toBeNull();
  });

  it('copia el documento v1 a una clave por evento y lo conserva', async () => {
    const legacyEvent = {
      id: mockLegacyId,
      establishmentId: VENUE,
      spaceId: null,
      title: mockTitle,
      date: TODAY,
      startsAt: mockStartsAt,
      endsAt: mockEndsAt,
      notes: '',
      kind: 'event' as const,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    };
    window.localStorage.setItem(
      mockSetItem,
      JSON.stringify({ events: [legacyEvent], seeded: [VENUE] }),
    );

    vi.resetModules();
    const migrated = await import('../../src/mocks/ownerEventsStore');

    expect(migrated.listEvents(VENUE).map((event) => event.id)).toEqual(['legacy-1']);
    expect(migrated.isOwnerEventsSeeded(VENUE)).toBe(true);
    // La v1 se conserva mientras pueda haber pestañas antiguas escribiendo.
    expect(window.localStorage.getItem('globalsport.owner-events.v1')).not.toBeNull();
  });
});

describe('reglas de los eventos', () => {
  const draft = makeEventDraft();

  it('valida título, fecha, horas y notas', () => {
    expect(validateEventDraft(makeValidateEventDraft()).title).toBeDefined();
    expect(validateEventDraft(makeValidateEventDraft2()).date).toBeDefined();
    expect(validateEventDraft(makeValidateEventDraft3()).endsAt).toBeDefined();
    expect(validateEventDraft({ ...draft, notes: makeLongInput() }).notes).toBeDefined();
    expect(validateEventDraft(draft)).toEqual({});
  });

  it('detecta choques en la misma cancha y con eventos globales', () => {
    const base = {
      id: mockId,
      establishmentId: VENUE,
      spaceId: mockSpaceId,
      title: mockTitle2,
      date: TODAY,
      startsAt: mockStartsAt2,
      endsAt: mockEndsAt3,
      notes: '',
      kind: 'event' as const,
      createdAt: mockCreatedAt,
      updatedAt: mockCreatedAt,
    };

    expect(findEventConflict([base], makeFindEventConflict())?.id).toBe('e1');
    expect(
      findEventConflict([base], makeFindEventConflict2()),
    ).toBeNull();
    expect(
      findEventConflict([{ ...base, spaceId: null }], makeFindEventConflict3())?.id,
    ).toBe('e1');
  });

  it('desplaza días sin cruzar mal el mes', () => {
    expect(shiftDateKey(mockShiftDateKey, sampleData.shiftDateKeyValue)).toBe('2027-01-01');
    expect(shiftDateKey(mockShiftDateKey2, -1)).toBe('2026-02-28');
  });
});
