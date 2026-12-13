import { describe, expect, it } from 'vitest';
import { editorVenueId, venueEditorHref } from './venueEditor';

describe('editor de datos de la sede', () => {
  it('enlaza al editor de esa sede con su ancla', () => {
    expect(venueEditorHref('est-1')).toBe(
      '/panel/establecimientos?editar=est-1#sede-est-1',
    );
    expect(venueEditorHref('est 1')).toBe(
      '/panel/establecimientos?editar=est%201#sede-est%201',
    );
  });

  it('solo abre el editor de una sede del dueño', () => {
    const venues = [{ id: 'est-1' }, { id: 'est-2' }];

    expect(editorVenueId('est-2', venues)).toBe('est-2');
    expect(editorVenueId('est-9', venues)).toBeNull();
    expect(editorVenueId(null, venues)).toBeNull();
    expect(editorVenueId('', venues)).toBeNull();
  });
});
