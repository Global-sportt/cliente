import { makeAssertPaginatedContinuation, makeAssertPaginatedContinuation2 } from './mocks/paginatedList.mock';
import { describe, expect, it } from 'vitest';
import { assertPaginatedContinuation } from '../../src/api/paginatedList';

describe('paginatedList', () => {
  it('termina cuando no hay más páginas', () => {
    expect(() =>
      assertPaginatedContinuation(makeAssertPaginatedContinuation()),
    ).not.toThrow();
  });

  it('exige cursor si hasMore es true', () => {
    expect(() =>
      assertPaginatedContinuation(makeAssertPaginatedContinuation2()),
    ).toThrow(/cursor/);
  });
});