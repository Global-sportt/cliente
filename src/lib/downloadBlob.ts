/**
 * Guarda un archivo que devuelve la API (por ejemplo el XLSX de la cartera).
 *
 * El blob se enlaza con un `<a download>` temporal: no se reescribe el archivo
 * en el navegador ni se depende de una ruta local, así el contenido siempre es
 * el que generó el servidor con el filtro vigente.
 */
export function saveBlob(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // El navegador necesita el URL vivo hasta que arranca la descarga.
  setTimeout(() => {
    if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
  }, 0);
}
