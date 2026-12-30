import { defineConfig } from 'vitest/config'
// Liga entre niveles de la IA: npm run torneo. PARTIDAS=8 para una muestra mayor.
export default defineConfig({ test: { include: ['pruebas/torneo/**/*.test.ts'], testTimeout: 600000, setupFiles: ["pruebas/sin-red.ts"] } })
