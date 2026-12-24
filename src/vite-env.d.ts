/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string;
declare const __BUILD_DATE__: string;

interface ImportMetaEnv {
  /** Adressen till påminnelsetjänsten (paminnelser/). Utelämnad: inställningen för påminnelser visas inte. */
  readonly VITE_PAMINNELSE_URL?: string;
}

interface Navigator {
  /** iOS Safari: true när appen körs från hemskärmen. */
  standalone?: boolean;
}
