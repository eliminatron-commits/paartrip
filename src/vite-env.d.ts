/// <reference types="svelte" />
/// <reference types="vite/client" />

// Beim Build über Vite `define` eingesetzt (siehe vite.config.ts).
declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;
declare const __COMMIT__: string;
/** Nur im Build für die Browser-Tests mit Testkapitel wahr (PAARTRIP_CONTENT=next, nur gegen localhost). */
declare const __TEST_HOOKS__: boolean;

interface ImportMetaEnv {
  /** Adresse des Workers ohne Schrägstrich am Ende (.env.production, .env.development oder Umgebung). */
  readonly VITE_API_URL: string;
}
