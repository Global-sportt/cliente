import { describe, expect, it } from 'vitest';
import { assertPaginatedContinuation } from './paginatedList';

describe('paginatedList', () => {
  it('termina cuando no hay más páginas', () => {
    expect(() =>
      assertPaginatedContinuation({ hasMore: false, nextCursor: null }),
    ).not.toThrow();
  });

  it('exige cursor si hasMore es true', () => {
    expect(() =>
      assertPaginatedContinuation({ hasMore: true, nextCursor: null }),
    ).toThrow(/cursor/);
  });
});