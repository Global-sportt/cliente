/** @vitest-environment jsdom */
import { iconProps } from './mocks/ContentIcons.mock';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import * as Glyphs from '../../../../src/components/dashboard/content/ContentIcons';

afterEach(cleanup);

const glyphNames = Object.keys(Glyphs) as Array<keyof typeof Glyphs>;

describe('ContentIcons', () => {
  it('expone todos los glifos como iconos Lucide accesibles', () => {
    expect(glyphNames.length).toBeGreaterThanOrEqual(20);
    for (const name of glyphNames) {
      const Glyph = Glyphs[name];
      const { container, unmount } = render(<Glyph {...iconProps} />);
      const svg = container.querySelector('svg');
      expect(svg, name).not.toBeNull();
      expect(svg?.getAttribute('width'), name).toBe('20');
      expect(svg?.getAttribute('aria-hidden'), name).toBe('true');
      expect(svg?.classList.contains('lucide'), name).toBe(true);
      unmount();
    }
  });
});
