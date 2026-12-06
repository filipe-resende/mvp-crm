import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
