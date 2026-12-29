export const draft = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  transferKey: 'llave-segura-2026',
};

export const mockClearEstablishmentDraft = 'u-1';

export const mockClearEstablishmentDraft2 = 'u-2';

export const makeEstablishmentDraftInput = () => ({
  ...draft,
  name: '  Cancha Norte  ',
  currency: 'cop' as const,
});

export const mockSetItem = '{no es json';

export const makeNameAndTransferKey = () => ({ name: 'Sede sin slug', transferKey: 'x' });

export const makeExtra = () => ({ ...draft, extra: 'x' });

export const makeDInput = () => ({ ...draft, name: 'Cancha Sur', slug: 'cancha-sur' });

export const makeNewer = () => ({ ...draft, name: 'Cancha Nueva', slug: 'cancha-nueva' });

export const mockAdoptEstablishmentDraft = 'u-9';

export const makeOwn = () => ({ ...draft, name: 'Cancha Propia', slug: 'cancha-propia' });

export const makeTransfer = () => ({ ...draft, name: 'Cancha Traspaso', slug: 'cancha-traspaso' });

export const makeLater = () => ({ ...draft, name: 'Cancha Este', slug: 'cancha-este' });

export const sampleData = {
  currency: 'cop',
} as const;
