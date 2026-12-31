/// <reference lib="webworker" />
import type { Equipo } from '../tipos'
import type { Nivel } from '../motor/partida'
import { ligero } from './niveles'
import { simular } from './simulador'

/** Prueba de la IA desde la app: juega batallas en un hilo aparte y va contando el resultado. */
self.onmessage = (e: MessageEvent<{ batallas: [number, Nivel, Nivel][]; equipos: Equipo[] }>) => {
  for (const [s, a, b] of e.data.batallas) {
    const t = performance.now(), eq = e.data.equipos, dos: [Equipo, Equipo] = [eq[s % eq.length], eq[(s + 1 + (s >> 1)) % eq.length]]
    try { const r = simular(s, [a, b], dos, [ligero(a), ligero(b)]); self.postMessage({ ok: true, a, b, pv: r.pv, pasos: r.pasos, peor: r.peor, ms: performance.now() - t, equipos: dos.map((x) => x.nombre) }) } catch (x) { self.postMessage({ ok: false, a, b, error: x instanceof Error ? x.message : String(x), equipos: dos.map((y) => y.nombre) }) }
  }
  self.postMessage({ fin: true })
}
