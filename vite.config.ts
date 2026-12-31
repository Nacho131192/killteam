import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const version = Date.now().toString(36)
/** Marca el service worker con la versión compilada para que nadie se quede con archivos viejos. */
const marcarCache = { name: 'marcar-cache', closeBundle() { try { const f = 'dist/sw.js'; writeFileSync(f, readFileSync(f, 'utf8').replace('__VERSION__', version)) } catch { /* en desarrollo no hay dist */ } } }

// Rutas relativas: la misma compilación sirve en GitHub Pages, en local o en cualquier subcarpeta.
export default defineConfig({
  base: './',
  plugins: [react(), marcarCache],
  define: { __COMPILACION__: JSON.stringify(version), __VERSION_APP__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // El servidor de publicación va varias veces más lento que un ordenador normal.
  test: { testTimeout: 40000, hookTimeout: 40000, setupFiles: ['pruebas/sin-red.ts'], include: ['pruebas/**/*.test.ts'], exclude: ['pruebas/pdf/**', 'pruebas/torneo/**', 'pruebas/estres/**', 'pruebas/equipos/**'] },
})
