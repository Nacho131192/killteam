/** Reparte batallas entre varios hilos. */
import { Worker } from 'node:worker_threads'
import type { Encargo, Fin } from './partidas'
export function cuadrilla(n: number, ruta: URL) {
  const hilos = Array.from({ length: n }, () => new Worker(ruta)), libres = [...hilos], cola: { x: Encargo; ok: (r: Fin) => void }[] = []
  const sigue = () => { while (libres.length && cola.length) { const h = libres.pop()!, c = cola.shift()!; h.once('message', (m: { r: Fin }) => { libres.push(h); c.ok(m.r); sigue() }); h.postMessage({ id: 0, x: c.x }) } }
  return { juega: (xs: Encargo[]) => Promise.all(xs.map((x) => new Promise<Fin>((ok) => { cola.push({ x, ok }); sigue() }))), cierra: () => hilos.forEach((h) => h.terminate()) }
}
