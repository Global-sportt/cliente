/** @vitest-environment jsdom */
import { makeUsePageMeta, makeUsePageMeta2, makeUsePageMeta3 } from './mocks/seo.mock';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePageMeta } from '../../src/lib/seo';

function robotsContent(): string | null {
  return (
    document.head
      .querySelector('meta[name="robots"]')
      ?.getAttribute('content') ?? null
  );
}

function canonicalHref(): string | null {
  return (
    document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ??
    null
  );
}

afterEach(() => {
  document.head
    .querySelectorAll(
      'meta[name="robots"], meta[name="description"], meta[property^="og:"], link[rel="canonical"]',
    )
    .forEach((node) => node.remove());
  document.title = '';
});

describe('usePageMeta', () => {
  it('declara index,follow en una página indexable', () => {
    renderHook(() =>
      usePageMeta(makeUsePageMeta()),
    );

    expect(robotsContent()).toBe('index,follow');
    expect(canonicalHref()).toBe('http://localhost:3000/sedes');
  });

  it('declara noindex,follow y restaura el robots anterior al desmontar', () => {
    const { unmount } = renderHook(() =>
      usePageMeta(makeUsePageMeta2()),
    );
    expect(robotsContent()).toBe('noindex,follow');

    unmount();
    expect(robotsContent()).toBeNull();
  });

  it('no deja un meta de robots vacío que herede un noindex previo', () => {
    const { unmount } = renderHook(() =>
      usePageMeta(makeUsePageMeta2()),
    );
    unmount();

    renderHook(() => usePageMeta(makeUsePageMeta3()));
    expect(robotsContent()).toBe('index,follow');
  });
});
