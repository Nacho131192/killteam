import mapa from '../data/sonidos.json'
import { ajustes, alCambiarAjustes } from '../estado/ajustes'
import { nave, recetas, type Cuadro } from './recetas'

export type Sonido = Exclude<keyof typeof mapa, '_ayuda'>
interface Entrada { nombre: string; sintesis: string; archivo: string | null; ganancia: number }
const entradas = mapa as unknown as Record<Sonido, Entrada>

let ctx: AudioContext | null = null, maestro: GainNode, ruido: AudioBuffer
let pararAmbiente: (() => void) | null = null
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
const cuadro = (ganancia: number): Cuadro => {
  const g = ctx!.createGain()
  g.gain.value = ganancia
  g.connect(maestro)
  return { ctx: ctx!, salida: g, t: ctx!.currentTime + 0.01, ruido }
}
function ajustar() {
  if (!ctx) return
  const a = ajustes()
  maestro.gain.setTargetAtTime(a.silencio ? 0 : a.volumen, ctx.currentTime, 0.03)
  const quiere = a.ambiente && !a.silencio && !document.hidden
  if (quiere && !pararAmbiente) pararAmbiente = nave(cuadro(entradas.ambiente.ganancia))
  else if (!quiere && pararAmbiente) { pararAmbiente(); pararAmbiente = null }
}
export function sonar(id: Sonido) {
  const e = entradas[id], a = ajustes()
  if (!e || a.silencio || !preparar()) return
  if (e.archivo) {
    const hecho = muestras.get(e.archivo)
    if (hecho) { const s = ctx!.createBufferSource(); s.buffer = hecho; s.connect(cuadro(e.ganancia).salida); s.start(); return }
    if (hecho === undefined) {
      muestras.set(e.archivo, null)
      fetch(e.archivo).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((b) => muestras.set(e.archivo!, b)).catch(() => {})
    }
  }
  recetas[e.sintesis]?.(cuadro(e.ganancia))
}
export const listaSonidos = Object.entries(entradas).filter(([k]) => k !== '_ayuda' && k !== 'ambiente') as [Sonido, Entrada][]
export function iniciarSonido() {
  window.addEventListener('pointerdown', () => preparar(), { once: true })
  document.addEventListener('visibilitychange', ajustar)
  alCambiarAjustes(ajustar)
}
