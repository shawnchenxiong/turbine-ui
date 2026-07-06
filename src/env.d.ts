/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly MOCK: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_WS_URL: string
  readonly VITE_APP_TITLE: string
  readonly VITE_APP_NAME_CN: string
  readonly VITE_APP_NAME_EN: string
  readonly VITE_APP_PROJECT_OVERVIEW: string
  readonly VITE_TIANDITU_TK: string
  readonly VITE_CESIUM_TOKEN: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

