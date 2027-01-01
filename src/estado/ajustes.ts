import { useSyncExternalStore } from 'react'
import type { Nivel } from '../motor/partida'
import type { CapasVisuales } from '../tablero/perfiles'

export interface Ajustes { volumen: number; silencio: boolean; ambiente: boolean; particulas: boolean; tutorialVisto: boolean; calidad: Calidad; capas: { control: boolean; amenaza: boolean; alcance: boolean; rastro: boolean }; seguir: boolean; ritmoIA: 'pausada' | 'normal' | 'rapida'; intenciones: boolean; nivelIA: Nivel; /** Último equipo llevado */ equipo?: string; distancia: boolean; /** Ver rodar los dados o mostrar el resultado al momento */ dados: 'bandeja' | 'rapidos'; /** Capas del acabado 3D, cada una con su interruptor */ visual: CapasVisuales; sala?: SalaGuardada | null }
export type Calidad = 'auto' | 'ultra' | 'alta' | 'media' | 'baja' | 'plano'
export interface SalaGuardada { codigo: string; testigo: string; lado: 0 | 1; partida: string }
const CLAVE = 'hyc.ajustes'
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
const base: Ajustes = { volumen: 0.6, silencio: false, ambiente: false, particulas: !quieto, tutorialVisto: false, calidad: 'auto', capas: { control: true, amenaza: false, alcance: true, rastro: true }, seguir: false, ritmoIA: 'normal', intenciones: true, nivelIA: 'veterano', distancia: false, dados: 'bandeja', visual: { minis: true, standees: true, atmosfera: true, post: true, cine: !quieto }, sala: null }
export const leerLocal = <T,>(k: string, defecto: T): T => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : defecto } catch { return defecto } }
/** Devuelve false si el navegador no deja guardar (modo privado o espacio agotado). */
export const guardarLocal = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }

let actual: Ajustes = { ...base, ...leerLocal<Partial<Ajustes>>(CLAVE, {}) }
const oyentes = new Set<() => void>()
export const ajustes = () => actual
export const alCambiarAjustes = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
export function cambiarAjustes(c: Partial<Ajustes>) { actual = { ...actual, ...c }; guardarLocal(CLAVE, actual); oyentes.forEach((f) => f()) }
export const useAjustes = () => useSyncExternalStore(alCambiarAjustes, ajustes)

let webgl: boolean | null = null
let potente = false
const hayWebgl = () => (webgl ??= (() => {
  try {
    const g = document.createElement('canvas').getContext('webgl2')
    if (!g) return false
    const x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER))
    // Tarjetas dedicadas y chips de Apple de escritorio: pueden con el modo Ultra.
    potente = /(RTX|GTX 1[06]\d\d|GTX 9[78]0|Radeon (RX|Pro)|Arc\(?T?M?\)? [AB]\d|Apple M\d)/i.test(n)
    g.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch { return false }
})())
/** Calidad que se usa de verdad: en automático depende del dispositivo. */
export function calidadReal(c: Calidad = actual.calidad): Exclude<Calidad, 'auto'> {
  if (!hayWebgl()) return 'plano'
  if (c !== 'auto') return c
  const movil = matchMedia('(pointer: coarse)').matches || innerWidth < 800, nucleos = navigator.hardwareConcurrency ?? 4, memoria = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  if (nucleos <= 4 && (movil || memoria <= 4)) return 'baja'
  return movil || nucleos < 6 ? 'media' : potente && nucleos >= 8 ? 'ultra' : 'alta'
}
