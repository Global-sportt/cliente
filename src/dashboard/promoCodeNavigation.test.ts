import { describe, expect, it } from 'vitest';
import { promoCodeUrlForClient } from './promoCodeNavigation';

describe('promoCodeUrlForClient', () => {
  it('incluye el id del cliente en la ruta de códigos', () => {
    expect(promoCodeUrlForClient('user-42')).toBe('/panel/codigos?clientId=user-42');
  });
});