export function snapshot(overrides: Record<string, unknown> = {}) {
  return {
    establishmentId: 'est-1',
    plan: { id: 'basic', name: 'Básico' },
    permissions: {},
    capabilities: ['eventos.gestionar'],
    ...overrides,
  };
}

export const mockUseCapabilities = 'est-1';
