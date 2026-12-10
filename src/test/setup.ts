/**
 * Node 22+ puede exponer un `localStorage` global experimental (vacío si no se
 * pasó `--localstorage-file`). Vitest omite entonces el Storage de jsdom y los
 * tests que persisten eventos se quedan sin almacenamiento. Recuperamos el de
 * jsdom cuando exista.
 */
interface JsdomGlobal {
  jsdom?: { window?: Window };
}

const jsdomWindow = (globalThis as unknown as JsdomGlobal).jsdom?.window;

if (
  typeof window !== 'undefined' &&
  typeof window.localStorage === 'undefined' &&
  jsdomWindow?.localStorage
) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: jsdomWindow.localStorage,
    configurable: true,
  });
}
