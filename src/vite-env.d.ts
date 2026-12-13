/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  /**
   * `off` (por defecto): el portal solo exige sesión y los permisos salen del
   * fixture local. `strict`: el guard aplica `GET /auth/me/permissions`.
   */
  readonly VITE_AUTHZ_GUARD?: 'off' | 'strict';
  /** `0` desactiva la vista previa sin guards en desarrollo. */
  readonly VITE_ROUTES_UNPROTECTED?: string;
  readonly VITE_PAYMENT_FLOW_MOCK?: string;
  /** `1`: clientes mock en códigos promocionales sin API de clientes. */
  readonly VITE_OWNER_CONTENT_DEMO?: string;
  /** Descarga de la app por plataforma; sin valor se muestra «Próximamente». */
  readonly VITE_APP_IOS_URL?: string;
  readonly VITE_APP_ANDROID_URL?: string;
  readonly VITE_APP_WEB_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
