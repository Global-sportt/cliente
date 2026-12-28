/** @vitest-environment jsdom */
import { makeBlob, mockSaveBlob } from './mocks/downloadBlob.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveBlob } from '../../src/lib/downloadBlob';

describe('saveBlob', () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  beforeEach(() => {
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:creditos'),
      revokeObjectURL: vi.fn(),
    });
    click.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('descarga el blob con el nombre indicado sin dejar enlaces en el DOM', () => {
    saveBlob(new Blob(makeBlob()), mockSaveBlob);

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    const anchor = click.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('creditos-2026-12-13.xlsx');
    expect(anchor.href).toBe('blob:creditos');
    expect(document.querySelectorAll('a[download]')).toHaveLength(0);
  });
});
