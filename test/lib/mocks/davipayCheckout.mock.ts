import type { CardPaymentStartResponse } from '../../../src/api/cardPayments';

export const session: CardPaymentStartResponse = {
  paymentId: 'pay-1',
  reference: 'REF',
  status: 'pending',
  currency: 'COP',
  bookingAmountMinor: '1',
  platformFeeMinor: '0',
  gatewayFeeEstimatedMinor: '0',
  totalMinor: '1',
  internationalCardsAllowed: true,
  checkout: {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'https://checkout.example/checkout.js',
    testMode: true,
  },
};

export const makeCases = () => (['http://checkout.epayco.co/checkout-v2.js','https://otro.example/script.js','/checkout.js']);

export const makeOpenDavipayCheckout = () => ({lockKey:'test'});

export const makeCallback = () => ({ name: 'test' });

export const mockSafeCheckoutUrl = 'https://checkout.example/checkout.js';

export const mockSafeCheckoutUrl2 = 'http://localhost:8080/checkout.js';

export const mockEmail = 'https://user:pass@checkout.example/x.js';

export const makeOpenDavipayCheckout2 = () => ({
  checkout: {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'javascript:alert(1)',
    testMode: true,
  },
});

export const sampleData = {
  standard: 'standard',
  onpage: 'onpage',
  response: 1,
  response2: 2,
  safeCheckoutUrlInput: 'javascript:alert(1)',
  safeCheckoutUrlInput2: 'data:text/html,<script></script>',
  emptyText: '',
  safeCheckoutUrlValue: 42,
} as const;
