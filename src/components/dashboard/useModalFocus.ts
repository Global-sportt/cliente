import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Foco y teclado de un diálogo modal: entra al abrir, contiene Tab y
 * restaura el foco del disparador al cerrar. Escape respeta `blocked`.
 */
export function useModalFocus<T extends HTMLElement>({
  onEscape,
  active = true,
  blocked = false,
}: {
  onEscape: () => void;
  active?: boolean;
  blocked?: boolean;
}): RefObject<T | null> {
  const ref = useRef<T>(null);
  const escapeRef = useRef(onEscape);
  const blockedRef = useRef(blocked);
  escapeRef.current = onEscape;
  blockedRef.current = blocked;

  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    const previous = document.activeElement as HTMLElement | null;

    const focusables = () =>
      node
        ? [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
            (element) =>
              !element.hasAttribute('disabled') &&
              element.getAttribute('aria-hidden') !== 'true',
          )
        : [];

    (focusables()[0] ?? node)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!blockedRef.current) {
          event.preventDefault();
          escapeRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        node?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const outside = !node?.contains(document.activeElement);
      if (event.shiftKey) {
        if (document.activeElement === first || outside) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || outside) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [active]);

  return ref;
}
