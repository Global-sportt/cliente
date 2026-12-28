export const mockPublishedAt = '2026-12-12T10:00:00.000Z';

export const makeNotFoundError = () => ({ status: 404, data: { code: 'NOT_FOUND' as const } });

export const makeTituloInput = () => ({
  target: { value: 'Aviso de temporada' },
});

export const makeContenidoInput = () => ({
  target: { value: 'Cerramos el 20 de diciembre.' },
});

export const mockEstablishmentId = 'est-1';

export const mockPublishNews = '2026-12-20';
