/**
 * Enlaces al editor de datos de una sede ya existente.
 *
 * El checklist de primer acceso no puede mandar al listado genérico: el dueño
 * necesita editar justo la sede que tiene el dato pendiente. `?editar=<id>`
 * abre el formulario de esa sede en «Mis establecimientos» y el ancla
 * `#sede-<id>` lo deja a la vista.
 */
const EDITOR_PATH = '/panel/establecimientos';

export function venueEditorHref(establishmentId: string): string {
  const id = encodeURIComponent(establishmentId);
  return `${EDITOR_PATH}?editar=${id}#sede-${id}`;
}

/**
 * Sede que debe abrir su editor con el parámetro `editar`.
 *
 * Solo devuelve un id si la sede pertenece al dueño: un parámetro con otra
 * sede (o basura) no abre el editor de una sede ajena.
 */
export function editorVenueId(
  param: string | null | undefined,
  venues: readonly { id: string }[],
): string | null {
  if (!param) return null;
  return venues.some((venue) => venue.id === param) ? param : null;
}
