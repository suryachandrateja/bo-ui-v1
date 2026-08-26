/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FRAPPE_API_BASE?: string
  readonly VITE_FRAPPE_BACKEND_ORIGIN?: string
  readonly VITE_FRAPPE_METHOD_NAMESPACE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
