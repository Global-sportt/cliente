import type { CapabilityCode } from '../api/capabilities';

/**
 * Catálogo de funciones de pago que la UI presenta cuando el plan de una sede
 * no las incluye. La clave técnica (`CapabilityCode`) nunca se muestra: aquí
 * vive el nombre visible, el resumen y los beneficios que la mejoran.
 */
export interface PremiumFeatureInfo {
  capability: CapabilityCode | string;
  label: string;
  summary: string;
  benefits: string[];
}

export const PREMIUM_FEATURES: Record<CapabilityCode, PremiumFeatureInfo> = {
  'eventos.gestionar': {
    capability: 'eventos.gestionar',
    label: 'Eventos deportivos',
    summary: 'Organiza competencias, inscripciones, equipos y tablas de posiciones.',
    benefits: [
      'Crear competencias y calendarios',
      'Inscripciones por equipo o jugador',
      'Resultados y tabla de posiciones',
    ],
  },
  'noticias.crear': {
    capability: 'noticias.crear',
    label: 'Noticias de la sede',
    summary: 'Publica novedades, avisos y promociones en la vitrina de tu sede.',
    benefits: [
      'Publicar noticias y avisos',
      'Destacar novedades en la página pública',
      'Mantener informados a tus clientes',
    ],
  },
  'convocatorias.lanzar': {
    capability: 'convocatorias.lanzar',
    label: 'Convocatorias de jugadores',
    summary: 'Convoca jugadores para completar tus reservas y partidos.',
    benefits: [
      'Lanzar convocatorias desde una reserva',
      'Recibir adhesiones de jugadores',
      'Cubrir cupos de tus canchas',
    ],
  },
};

const GENERIC_FEATURE: PremiumFeatureInfo = {
  capability: 'premium',
  label: 'Funciones premium',
  summary: 'Esta función forma parte de los planes de pago de Global Sport.',
  benefits: [
    'Desbloquea las funciones contratadas de tu sede',
    'Gestiona tu plan cuando quieras',
  ],
};

export function premiumFeatureFor(capability: string): PremiumFeatureInfo {
  return (
    PREMIUM_FEATURES[capability as CapabilityCode] ?? {
      ...GENERIC_FEATURE,
      capability,
    }
  );
}
