import { defineConfig } from 'vite'
// Empaqueta el entrenamiento de la IA para Node: npm run entrenar.
export default defineConfig({ publicDir: false, build: { ssr: true, outDir: 'dist-entreno', emptyOutDir: true, minify: false, rollupOptions: { input: { entrenar: 'herramientas/entreno/entrenar.ts', medir: 'herramientas/entreno/medir.ts', obrero: 'herramientas/entreno/obrero.ts' }, output: { entryFileNames: '[name].js' } } } })
