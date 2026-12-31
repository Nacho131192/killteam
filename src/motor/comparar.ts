/**
 * Telemetría para decidir: qué pasaría, de media, al disparar a cada enemigo. Solo lee la partida y simula
 * con las mismas cuentas del asalto; no cambia nada ni propone jugadas que las reglas no permitan.
 */
import type { Arma } from '../tipos'
import { nuevoDisparo, otro, vivas, type Partida, type Unidad } from './partida'
import { prepararDisparo, pronosticar, vetoArma, vetoBlanco, visionDe } from './asalto'
import type { Vision } from './geometria'

export interface Comparado { u: Unidad; /** Por qué no se le puede disparar, o null */ no: string | null; v: Vision | null; medio: number; baja: number; /** Parte de las tiradas que hace cada cantidad de daño */ reparto: number[] }
/** Azar con semilla: las cifras no bailan cada vez que se redibuja la pantalla. */
export const azarFijo = (semilla: number) => { let s = (semilla * 2654435761) >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) }

/** Tiradas simuladas y semilla propia de cada blanco: la misma pregunta da la misma cifra en toda la pantalla. */
export const TIRADAS = 400
export const semillaDe = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)

const memoria = new WeakMap<Partida, Map<string, Comparado[]>>()
/** Compara todos los blancos de un arma, primero los posibles y por cercanía. */
export function compararBlancos(p: Partida, yo: Unidad, w: Arma, n = TIRADAS): Comparado[] {
  let m = memoria.get(p)
  if (!m) memoria.set(p, (m = new Map()))
  const k = `${yo.id}/${w.id}/${n}`, ya = m.get(k)
  if (ya) return ya
  const sinArma = vetoArma(p, yo, w)
  const xs = vivas(p, otro(yo.lado)).map((u): Comparado => {
    const no = sinArma ?? vetoBlanco(p, yo, w, u), r = no ? null : pronosticar(p, nuevoDisparo(p, w.id, u.id, { ...prepararDisparo(p, yo, w, u), manual: false }), n, azarFijo(semillaDe(u.id)))
    return { u, no, v: visionDe(p, yo, u), medio: r?.medio ?? 0, baja: r?.baja ?? 0, reparto: r?.reparto ?? [] }
  }).sort((a, b) => Number(!!a.no) - Number(!!b.no) || (a.v?.distancia ?? 0) - (b.v?.distancia ?? 0))
  m.set(k, xs)
  return xs
}
/** Cobertura en una palabra, de menos a más protegido. */
export const cubierta = (v: Vision | null, u: Unidad): 'limpio' | 'ofuscado' | 'cubierto' | 'oculto' | null => (!v ? null : v.cubierto && u.orden === 'ocultar' ? 'oculto' : v.cubierto ? 'cubierto' : v.ofuscado ? 'ofuscado' : 'limpio')
