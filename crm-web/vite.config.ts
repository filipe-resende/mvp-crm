import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Mesmo alias do tsconfig.app.json: @/ = src/.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    proxy: {
      // API .NET (crm-app), que já expõe as rotas sob /api.
      '/api': {
        target: 'http://localhost:5217',
        changeOrigin: true,
      },
    },
  },
})
