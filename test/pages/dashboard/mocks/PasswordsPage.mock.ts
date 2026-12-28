import type { PublicUser } from '../../../../src/api/types';
import { PREVIEW_USER } from '../../../../src/auth/routePreview';

export const users: PublicUser[] = [
  {
    ...PREVIEW_USER,
    id: 'user-1',
    email: 'ana@mock.test',
    displayName: 'Ana Pérez',
    status: 'active',
    emailVerified: true,
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    ...PREVIEW_USER,
    id: 'user-2',
    email: 'beto@mock.test',
    displayName: 'Beto Ruiz',
    status: 'suspended',
    emailVerified: true,
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const makeCases = () => (['/panel/contrasenas']);

export const makeSetUserPasswordResponse = () => ({ message: 'Contraseña actualizada' });

export const makeNombreOCorreoInput = () => ({
  target: { value: 'beto' },
});

export const makeNuevaContrasenaInput = () => ({
  target: { value: 'frase-segura-123' },
});

export const makeRepiteLaContrasenaInput = () => ({
  target: { value: 'frase-segura-124' },
});

export const makeNombreOCorreoInput2 = () => ({
  target: { value: 'zzz' },
});
