// Matchers do DOM (toBeInTheDocument, toHaveValue...) e limpeza da tela entre os testes.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
