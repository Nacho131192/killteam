import { defineConfig } from 'vitest/config'
// Los 50 equipos: ficha completa, comandos legales y batallas de la IA hasta el final. npm run equipos (RONDAS=4 para más; SEMILLA la cambia).
export default defineConfig({ test: { include: ['pruebas/equipos/**/*.test.ts'], testTimeout: 60000, setupFiles: ['pruebas/sin-red.ts'] } })
