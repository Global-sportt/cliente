import { mockPromoCodeUrlForClient } from './mocks/promoCodeNavigation.mock';
import { describe, expect, it } from 'vitest';
import { promoCodeUrlForClient } from '../../src/dashboard/promoCodeNavigation';

describe('promoCodeUrlForClient', () => {
  it('incluye el id del cliente en la ruta de códigos', () => {
    expect(promoCodeUrlForClient(mockPromoCodeUrlForClient)).toBe('/panel/codigos?clientId=user-42');
  });
});