import { sampleData, rows } from './mocks/pagination.mock';
import { describe, expect, it } from 'vitest';
import { paginate } from '../../src/dashboard/pagination';

describe('paginate', () => {
  it('recorta la primera página', () => {
    const page = paginate(rows, sampleData.paginateValue, sampleData.paginateValue2);
    expect(page.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(page).toMatchObject({ page: 1, pageCount: 3, total: 23, from: 1, to: 8 });
  });

  it('recorta la última página parcial', () => {
    const page = paginate(rows, sampleData.paginateValue3, sampleData.paginateValue2);
    expect(page.items).toEqual([17, 18, 19, 20, 21, 22, 23]);
    expect(page).toMatchObject({ page: 3, pageCount: 3, from: 17, to: 23 });
  });

  it('acota una página fuera de rango', () => {
    expect(paginate(rows, sampleData.paginateValue4, sampleData.paginateValue2).page).toBe(3);
    expect(paginate(rows, sampleData.zero, sampleData.paginateValue2).page).toBe(1);
    expect(paginate(rows, -4, sampleData.paginateValue2).page).toBe(1);
  });

  it('con la lista vacía deja una sola página vacía', () => {
    const page = paginate([], sampleData.paginateValue5, sampleData.paginateValue2);
    expect(page).toMatchObject({ items: [], page: 1, pageCount: 1, total: 0, from: 0, to: 0 });
  });

  it('soporta un tamaño de página mayor que la lista', () => {
    const page = paginate(rows.slice(0, 3), sampleData.paginateValue, sampleData.paginateValue6);
    expect(page).toMatchObject({ pageCount: 1, from: 1, to: 3 });
  });
});
