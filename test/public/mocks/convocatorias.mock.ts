import { type Convocatoria } from '../../../src/public/convocatorias';

export function convocatoria(overrides: Partial<Convocatoria> = {}): Convocatoria {
  return {
    id: 'call-1',
    establishmentId: 'est-1',
    description: 'Busco jugadores para completar la cancha.',
    slots: 4,
    status: 'open',
    joinedCount: 0,
    remainingSlots: 4,
    createdAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

export const makeConvocatoria = () => ({ joinedCount: 1, remainingSlots: 3 });

export const makeConvocatoria2 = () => ({ joinedCount: 4, remainingSlots: 0 });

export const makeClosedConvocatoria = () => ({ status: 'closed' as const });

export const makeCancelledConvocatoria = () => ({ status: 'cancelled' as const, remainingSlots: 4 });

export const makeConvocatoria3 = () => ({ organizedByMe: true });

export const makeConvocatoria4 = () => ({ organizedByMe: false });

export const makeConvocatoria5 = () => ({ joinedByMe: true });

export const makeConvocatoria6 = () => ({ joinedByMe: false });

export const makeConvocatoria7 = () => ({
  createdByUserId: 'organizer',
  participants: [{ userId: 'player', joinedAt: '2026-12-10T11:00:00.000Z' }],
});

export const makeValidateConvocatoriaDraft = () => ({ description: 'corta', slots: 3 });

export const makeValidateConvocatoriaDraft2 = () => ({
  description: 'Descripción suficientemente larga',
  slots: 0,
});

export const makeValidateConvocatoriaDraft3 = () => ({
  description: 'Descripción suficientemente larga',
  slots: 6,
});

export const mockFormatConvocatoriaDate = '2030-01-01T15:00:00.000Z';

export const sampleData = {
  full: 'full',
  closed: 'closed',
  open: 'open',
  u1Id: 'u1',
  organizer: 'organizer',
  player: 'player',
  otro: 'otro',
  full2: 'FULL',
  owner: 'OWNER',
  noEsFecha: 'no-es-fecha',
  currencyUTC: 'UTC',
} as const;
