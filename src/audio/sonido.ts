import mapa from '../data/sonidos.json'
import { ajustes, alCambiarAjustes, calidadReal } from '../estado/ajustes'
import { nave, recetas, type Cuadro } from './recetas'

export type Sonido = Exclude<keyof typeof mapa, '_ayuda'>
interface Entrada { nombre: string; sintesis: string; archivo: string | null; ganancia: number }
const entradas = mapa as unknown as Record<Sonido, Entrada>

let ctx: AudioContext | null = null, maestro: GainNode, ruido: AudioBuffer
let pararAmbiente: (() => void) | null = null, siesta = 0
const muestras = new Map<string, AudioBuffer | null>()

/** Los navegadores solo permiten sonar tras un gesto: se llama desde el primer toque. */
function preparar(): AudioContext | null {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return ctx }
  try {
    ctx = new AudioContext()
    maestro = ctx.createGain()
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    maestro.connect(comp).connect(ctx.destination)
    ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = ruido.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    ajustar()
  } catch { ctx = null }
  return ctx
}
const cuadro = (ganancia: number, continuo = false): Cuadro => {
  const g = ctx!.createGain()
  g.gain.value = ganancia
  g.connect(maestro)
  // Cada efecto suelta su rama al acabar; si no, se acumulan en partidas largas.
  if (!continuo) setTimeout(() => g.disconnect(), 6000)
  return { ctx: ctx!, salida: g, t: ctx!.currentTime + 0.01, ruido }
}
function ajustar() {
  if (!ctx) return
  const a = ajustes()
  maestro.gain.setTargetAtTime(a.silencio ? 0 : a.volumen, ctx.currentTime, 0.03)
  const quiere = a.ambiente && !a.silencio && !document.hidden
  if (quiere && !pararAmbiente) pararAmbiente = nave(cuadro(entradas.ambiente.ganancia, true))
  else if (!quiere && pararAmbiente) { pararAmbiente(); pararAmbiente = null }
  // En segundo plano o en silencio el motor de audio se duerme y no gasta batería.
  clearTimeout(siesta)
  if (document.hidden || a.silencio) siesta = window.setTimeout(() => { if (ctx?.state === 'running' && (document.hidden || ajustes().silencio)) void ctx.suspend() }, 2500)
  else if (ctx.state === 'suspended') void ctx.resume()
}
const ultimos = new Map<Sonido, number>()
/** `fuerza` (0 a 1) baja el volumen de los golpes flojos. */
export function sonar(id: Sonido, fuerza = 1) {
  const e = entradas[id], a = ajustes(), t = performance.now()
  // El mismo efecto dos veces casi a la vez solo ensucia.
  if (!e || a.silencio || document.hidden || t - (ultimos.get(id) ?? -99) < (id === 'dado' ? 24 : 45) || !preparar()) return
  ultimos.set(id, t)
  if (e.archivo) {
    const hecho = muestras.get(e.archivo)
    if (hecho) { const s = ctx!.createBufferSource(); s.buffer = hecho; s.connect(cuadro(e.ganancia * fuerza).salida); s.start(); return }
    if (hecho === undefined) {
      muestras.set(e.archivo, null)
      fetch(e.archivo).then((r) => { if (!r.ok) throw new Error(`Falta ${e.archivo}`); return r.arrayBuffer() }).then((b) => ctx!.decodeAudioData(b)).then((b) => muestras.set(e.archivo!, b)).catch(() => {})
    }
  }
  recetas[e.sintesis]?.(cuadro(e.ganancia * fuerza))
}
/** Ruido de una tirada completa. Con la bandeja no hace falta: suena cada golpe. */
export const sonarTirada = () => { if (ajustes().dados !== 'bandeja' || calidadReal() === 'plano' || matchMedia('(prefers-reduced-motion: reduce)').matches) sonar('dados') }
export const listaSonidos = Object.entries(entradas).filter(([k]) => k !== '_ayuda' && k !== 'ambiente') as [Sonido, Entrada][]
/** Efectos sin receta y archivos propios que no responden. */
export async function revisarSonidos(): Promise<{ total: number; mal: string[] }> {
  const xs = Object.entries(entradas).filter(([k]) => k !== '_ayuda'), mal: string[] = []
  await Promise.all(xs.map(async ([k, e]) => {
    if (e.archivo) { try { const r = await fetch(e.archivo, { method: 'HEAD' }); if (r.ok) return } catch { /* se apunta abajo */ } mal.push(e.nombre) }
    else if (k !== 'ambiente' && !recetas[e.sintesis]) mal.push(e.nombre)
  }))
  return { total: xs.length, mal }
}
export function iniciarSonido() {
  // Cualquier primer gesto vale: ratón, dedo o teclado.
  const despertar = () => { if (preparar()) for (const x of ['pointerdown', 'keydown'] as const) window.removeEventListener(x, despertar) }
  for (const x of ['pointerdown', 'keydown'] as const) window.addEventListener(x, despertar)
  document.addEventListener('visibilitychange', ajustar)
  alCambiarAjustes(ajustar)
}
