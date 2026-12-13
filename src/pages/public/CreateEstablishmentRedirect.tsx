import { Navigate } from 'react-router-dom';
import { CREATE_ESTABLISHMENT_PATH } from '../../auth/managedEstablishments';

/**
 * CTA público `/crear-establecimiento`.
 *
 * El asistente de alta de sede vive en el portal (`/registro/establecimiento`),
 * así que la URL pública solo redirige para no duplicar el formulario ni sus
 * reglas de sesión.
 */
export function CreateEstablishmentRedirect() {
  return <Navigate to={CREATE_ESTABLISHMENT_PATH} replace />;
}
