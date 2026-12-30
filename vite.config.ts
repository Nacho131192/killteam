import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Rutas relativas: la misma compilación sirve en GitHub Pages, en local o en cualquier subcarpeta.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['pruebas/**/*.test.ts'], exclude: ['pruebas/pdf/**'] },
})
