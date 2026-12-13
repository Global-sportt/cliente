/**
 * Zona horaria del navegador, en el formato que espera `Intl` (`America/Bogota`).
 *
 * La ficha propia calcula la edad cumplida con el calendario del usuario, no
 * con el de la sede: el cliente puede estar en otra zona que la cancha.
 * `UTC` es el respaldo cuando el entorno no informa zona (navegadores muy
 * antiguos, jsdom sin configurar).
 */
export function localTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && zone.trim() ? zone.trim() : 'UTC';
  } catch {
    return 'UTC';
  }
}
