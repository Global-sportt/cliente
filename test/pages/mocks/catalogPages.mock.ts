export const mockRenderAt = '/sedes';

export const mockRenderAt2 = '/sedes/ciudad/Bogot%C3%A1';

export const mockRenderAt3 = '/sedes/ciudad/%20';

export const mockRenderAt4 = '/sedes/deporte/Futbol';

export const mockRenderAt5 = '/sedes/deporte/%20';

export const makePublicCatalogFiltersResponse = () => ({
  cities: [{ slug: 'bogota', name: 'Bogotá', count: 3 }],
  sports: [{ slug: 'futbol', name: 'Fútbol' }],
});

export const mockRenderAt6 = '/mapa-del-sitio';

export const makePublicCatalogFiltersResponse2 = () => ({ cities: [], sports: [] });
