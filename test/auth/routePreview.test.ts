import { previewFlags } from './mocks/routePreview.mock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_ESTABLISHMENT_ID, PREVIEW_USER, routesPreviewOpen } from '../../src/auth/routePreview';

describe('routePreview', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('routesPreviewOpen respeta DEV y VITE_ROUTES_UNPROTECTED', () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', previewFlags.enabled);
    expect(routesPreviewOpen()).toBe(true);

    vi.stubEnv('VITE_ROUTES_UNPROTECTED', previewFlags.disabled);
    expect(routesPreviewOpen()).toBe(false);

    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', previewFlags.enabled);
    expect(routesPreviewOpen()).toBe(false);
  });

  it('expone sede y usuario de vista previa', () => {
    expect(PREVIEW_ESTABLISHMENT_ID).toMatch(/^00000000/);
    expect(PREVIEW_USER.email).toContain('preview@');
  });
});