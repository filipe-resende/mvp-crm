import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

// Testes do front: mesmos plugins e alias (@/ = src/) do Vite, num navegador simulado (jsdom).
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      // Zera o histórico de chamadas dos mocks entre os testes (cada teste define o retorno que quer).
      clearMocks: true,
    },
  }),
)
