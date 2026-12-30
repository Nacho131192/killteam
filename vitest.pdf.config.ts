import { defineConfig } from 'vitest/config'
// Pruebas del importador contra los PDF locales de pdf-oficiales/ (no se publican).
export default defineConfig({ test: { include: ['pruebas/pdf/**/*.test.ts'], testTimeout: 120000 } })
