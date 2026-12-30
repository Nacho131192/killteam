import { defineConfig } from 'vitest/config'
// La IA en todas sus dificultades y con todos los equipos, hasta el final: npm run estres (RONDAS=4 para más).
export default defineConfig({ test: { include: ['pruebas/estres/**/*.test.ts'], testTimeout: 120000, setupFiles: ['pruebas/sin-red.ts'] } })
