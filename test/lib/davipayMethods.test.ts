import { describe, expect, it } from 'vitest';
import { DAVIPAY_METHOD_OPTIONS } from '../../src/lib/davipayMethods';

describe('davipayMethods', () => {
  it('expone medios conocidos con id único', () => {
    const ids = DAVIPAY_METHOD_OPTIONS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('tdc');
    expect(ids).toContain('pse');
  });
});