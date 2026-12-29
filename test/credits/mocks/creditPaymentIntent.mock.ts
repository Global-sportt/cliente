export const INTENT = { amountMinor: '4500000', method: 'cash', note: null };

export const mockPaymentIntentKey = 'est-1';

export const mockPaymentIntentKey2 = 'cr-1';

export const makePaymentIntentKey = () => ({ ...INTENT, amountMinor: '100' });

export const makePaymentIntentKey2 = () => ({ ...INTENT, method: 'transfer' as const });

export const makePaymentIntentKey3 = () => ({ ...INTENT, note: 'otra' });

export const mockPaymentIntentKey3 = 'cr-2';

export const mockPaymentIntentKey4 = 'est-2';

export const makePaymentIntentSignature = () => ({
  ...INTENT,
  note: 'cédula 1020304050',
});
