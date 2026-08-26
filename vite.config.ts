import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import frappeui from 'frappe-ui/vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      'frappe-ui-source': fileURLToPath(new URL('./node_modules/frappe-ui/src', import.meta.url)),
    },
  },
  plugins: [
    frappeui({
      frappeProxy: {
        port: 5174,
        source: '^/(api|app|desk|assets|files|private)',
      },
      buildConfig: false,
      jinjaBootData: false,
      lucideIcons: true,
    }),
    vue(),
  ],
})
