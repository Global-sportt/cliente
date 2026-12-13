import { useSyncExternalStore } from 'react';
import {
  convocatoriasVersion,
  listConvocatorias,
  subscribeConvocatorias,
} from '../mocks/convocatoriasStore';
import type { Convocatoria } from './convocatorias';

/** Lista reactiva de convocatorias guardadas localmente (contrato pendiente). */
export function useConvocatorias(): {
  ready: boolean;
  items: Convocatoria[];
} {
  const version = useSyncExternalStore(
    subscribeConvocatorias,
    convocatoriasVersion,
    convocatoriasVersion,
  );

  return {
    ready: true,
    // `version` cambia en cada escritura del store y refresca la lista.
    items: version >= 0 ? listConvocatorias() : [],
  };
}
