/** @vitest-environment jsdom */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPromotion, resetOwnerContent } from '../mocks/ownerContentStore';
import { useOwnerContent } from './useOwnerContent';

beforeEach(() => {
  window.localStorage.clear();
  resetOwnerContent();
});

describe('useOwnerContent', () => {
  it('siembra el contenido de la sede y refleja las altas del store', async () => {
    const { result } = renderHook(() => useOwnerContent('est-1'));

    await waitFor(() => expect(result.current.ready).toBe(true));
    const seeded = result.current.promotions.length;
    expect(seeded).toBeGreaterThan(0);

    act(() => {
      createPromotion({
        establishmentId: 'est-1',
        title: 'Promo del hook',
        category: 'Promociones',
        description: 'Creada desde la prueba.',
        imageUrl: null,
        startsAt: '2026-12-01T00:00:00.000Z',
        endsAt: '2026-12-31T00:00:00.000Z',
      });
    });

    expect(result.current.promotions).toHaveLength(seeded + 1);
    expect(result.current.promotions[0].title).toBe('Promo del hook');
  });

  it('sin sede activa no siembra ni devuelve contenido', () => {
    const { result } = renderHook(() => useOwnerContent(null));

    expect(result.current).toEqual({ ready: false, promotions: [], codes: [] });
    expect(window.localStorage.getItem('globalsport.owner-content.v2')).toBeNull();
  });

  it('separa promociones y códigos por sede', async () => {
    const { result } = renderHook(() => useOwnerContent('est-2'));

    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(
      result.current.promotions.every((item) => item.establishmentId === 'est-2'),
    ).toBe(true);
    expect(result.current.codes.every((item) => item.establishmentId === 'est-2')).toBe(
      true,
    );
  });
});
