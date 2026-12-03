import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_ESTABLISHMENT_ID, PREVIEW_USER, routesPreviewOpen } from './routePreview';

describe('routePreview', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('routesPreviewOpen respeta DEV y VITE_ROUTES_UNPROTECTED', () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '1');
    expect(routesPreviewOpen()).toBe(true);

    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
    expect(routesPreviewOpen()).toBe(false);

    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '1');
    expect(routesPreviewOpen()).toBe(false);
  });

  it('expone sede y usuario de vista previa', () => {
    expect(PREVIEW_ESTABLISHMENT_ID).toMatch(/^00000000/);
    expect(PREVIEW_USER.email).toContain('preview@');
  });
});