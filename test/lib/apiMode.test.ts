import { mockStubEnv } from './mocks/apiMode.mock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  allowsOwnerContentDemoClients,
  apiBaseUrl,
  usesRemoteApi,
} from '../../src/lib/apiMode';

describe('apiMode', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('usesRemoteApi con proxy relativo y URL absoluta', () => {
    vi.stubEnv('VITE_API_BASE_URL', '/api/v1');
    expect(apiBaseUrl()).toBe('/api/v1');
    expect(usesRemoteApi()).toBe(true);

    vi.stubEnv('VITE_API_BASE_URL', mockStubEnv);
    expect(apiBaseUrl()).toBe('https://api.example.com/v1');
    expect(usesRemoteApi()).toBe(true);
  });

  it('allowsOwnerContentDemoClients solo con flag o sin API remota', () => {
    vi.stubEnv('VITE_API_BASE_URL', '/api/v1');
    expect(allowsOwnerContentDemoClients()).toBe(false);

    vi.stubEnv('VITE_OWNER_CONTENT_DEMO', '1');
    expect(allowsOwnerContentDemoClients()).toBe(true);

    vi.stubEnv('VITE_OWNER_CONTENT_DEMO', '0');
    expect(allowsOwnerContentDemoClients()).toBe(false);
  });
});