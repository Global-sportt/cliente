import {
  sampleData,
  mockVenueEditorHref,
  makeVenues,
  mockEditorVenueId,
  mockEditorVenueId2,
} from './mocks/venueEditor.mock';
import { describe, expect, it } from 'vitest';
import { editorVenueId, venueEditorHref } from '../../src/dashboard/venueEditor';

describe('editor de datos de la sede', () => {
  it('enlaza al editor de esa sede con su ancla', () => {
    expect(venueEditorHref(mockVenueEditorHref)).toBe(
      '/panel/establecimientos?editar=est-1#sede-est-1',
    );
    expect(venueEditorHref(sampleData.est1)).toBe(
      '/panel/establecimientos?editar=est%201#sede-est%201',
    );
  });

  it('solo abre el editor de una sede del dueño', () => {
    const venues = makeVenues();

    expect(editorVenueId(mockEditorVenueId, venues)).toBe('est-2');
    expect(editorVenueId(mockEditorVenueId2, venues)).toBeNull();
    expect(editorVenueId(null, venues)).toBeNull();
    expect(editorVenueId(sampleData.emptyText, venues)).toBeNull();
  });
});
