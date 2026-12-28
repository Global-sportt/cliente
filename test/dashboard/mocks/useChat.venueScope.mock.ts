export const makeMockResetResponse = () => ({ id: 't-1' });

export const makeMockResetResponse2 = () => ({ id: 'm-1' });

export const mockUseAdminChatThread = 'est-1';

export const makeSetQueryData = () => ({ id: 'a' });

export const makeSetQueryData2 = () => ({ id: 'b' });

export const makeSetQueryData3 = () => (['bookings', 'est-a']);

export const makeRerender = () => ({ id: 'est-b' });

export const makeSetQueryData4 = () => ({ id: 'c' });

export const makeRerender2 = () => ({ id: 'est-c' });

export const makeRerender3 = () => ({ id: null });

export const makeMutateAsync = () => ({ establishmentId: 'est-1', body: 'hola' });

export const mockMutateAsync = 'm-1';

export const makeMutateAsync2 = () => ({
  establishmentId: 'est-1',
  threadId: 't-1',
  body: 'hola',
});

export const mockUseMarkAdminChatRead = 't-1';

export const sampleData = {
  all: 'all',
} as const;
