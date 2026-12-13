import type { PublicUser } from '../api/types';

/**
 * Vista previa sin login ni sede (solo desarrollo). Desactivar con
 * `VITE_ROUTES_UNPROTECTED=0` en `.env.local`.
 */
export const routesPreviewOpen = (): boolean => {
  if (!import.meta.env.DEV) return false;
  const flag = import.meta.env.VITE_ROUTES_UNPROTECTED;
  return flag !== '0' && flag !== 'false' && flag !== 'off';
};

/** Sede ficticia para navegar el panel sin API. */
export const PREVIEW_ESTABLISHMENT_ID = '00000000-0000-4000-8000-000000000002';

/** Cancha de la vista previa: es de la sede ficticia, no del flujo de pago. */
export const PREVIEW_COURT_ID = '00000000-0000-4000-8000-000000000010';

export const PREVIEW_USER: PublicUser = {
  id: '00000000-0000-4000-8000-000000000099',
  email: 'preview@globalsport.local',
  status: 'active',
  emailVerified: true,
  displayName: 'Vista previa',
  firstName: 'Vista',
  lastName: 'previa',
  nationalId: null,
  residenceAddress: null,
  residenceCity: null,
  birthDate: null,
  sex: null,
  avatarUrl: null,
  locale: 'es-CO',
  createdAt: new Date(0).toISOString(),
};