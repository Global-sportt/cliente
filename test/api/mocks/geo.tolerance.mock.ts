export const makeVenueSummaryInput = () => ({ name: 'Sin slug' });

export const makeVenueSummaryInput2 = () => ({ slug: 'sin-nombre' });

export const makeVenueListInput = () => ({ items: [{ slug: 'x' }, { slug: 'ok', name: 'Ok' }] });

export const makeVenueListInput2 = () => ({ items: [], total: 0 });

export const makePages = () => ([
  {
    items: [
      { slug: 'a', name: 'A', city: 'Cali', sports: ['futbol', 'futbol', ''] },
      { slug: 'b', name: 'B', city: 'Cali', sports: ['rugby'] },
    ],
    page: 1,
    pageSize: 12,
    total: 2,
    totalPages: 2,
  },
  {
    items: [{ slug: 'c', name: 'C', city: null, sports: [] }],
    page: 2,
    pageSize: 12,
    total: 2,
    totalPages: 2,
  },
]);

export const makeHttp200Cities = () => ({
  status: 200,
  data: {
    cities: [null, { slug: '' }, { slug: 'cali' }, { slug: 'bogota', name: 'Bogotá', count: 3 }],
    sports: 'no',
  },
});
