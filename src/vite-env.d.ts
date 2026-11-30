/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  /**
   * `off` (por defecto): el portal solo exige sesión y los permisos salen del
   * fixture local. `strict`: el guard aplica `GET /auth/me/permissions`.
   */
  readonly VITE_AUTHZ_GUARD?: 'off' | 'strict';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
