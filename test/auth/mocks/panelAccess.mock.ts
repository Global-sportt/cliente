import { type PanelAccessCheck } from '../../../src/auth/panelAccess';

export function access(overrides: {
  permissions?: Record<string, 'platform' | 'establishment' | 'own'>;
  capabilities?: string[];
}): PanelAccessCheck {
  const permissions = overrides.permissions ?? {};
  const capabilities = new Set(overrides.capabilities ?? []);
  return {
    requirePermission: (code, options) => {
      const granted = permissions[code];
      if (!granted) return false;
      const scope = options?.scope ?? 'tenant';
      if (scope === 'platform') return granted === 'platform';
      if (scope === 'own') return granted === 'own';
      if (scope === 'tenant') return granted !== 'own';
      return true;
    },
    hasCapability: (code) => capabilities.has(code),
  };
}

export const makeAccess = () => ({
  permissions: { 'establishment:read': 'platform' as const, 'news:create': 'platform' as const },
});

export const makeAccess2 = () => ({
  permissions: { 'establishment:read': 'establishment' as const, 'news:create': 'establishment' as const },
});

export const makeAccess3 = () => ({ capabilities: ['noticias.crear'] });

export const makeAccess4 = () => ({
  permissions: { 'establishment:read': 'establishment' as const },
  capabilities: ['noticias.crear'],
});

export const makeAccess5 = () => ({ permissions: { 'establishment:read': 'establishment' as const } });

export const makeAccess6 = () => ({ permissions: { 'report:read': 'establishment' as const } });

export const sampleData = {
  panelCanchasRoute: '/panel/canchas',
} as const;
