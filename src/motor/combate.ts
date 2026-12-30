import type { Exitos } from './dados'
import type { Reglas } from './reglasArma'

/** Lucha cuerpo a cuerpo: los dos bandos resuelven sus éxitos por turnos. */
export interface Luchador {
  exitos: Exitos
  dano: [number, number]
  reglas: Reglas
  heridas: number
  /** Daño extra en el primer golpe (por ejemplo, ¡Por Cadia!) */
  extraPrimero?: number
  haGolpeado?: boolean
  haChocado?: boolean
  /** Resta al primer Daño normal de 3 o más que reciba */
  aguante?: number
  /** El aguante no se gasta con el primer golpe */
  cada?: boolean
}
export interface Lucha { bandos: [Luchador, Luchador]; turno: 0 | 1; acabada: boolean }
export type Tipo = 'critico' | 'normal'
export interface Jugada { dado: Tipo; hace: 'golpear' | 'bloquear'; contra?: Tipo }

const clave = (t: Tipo) => (t === 'critico' ? 'criticos' : 'normales') as keyof Exitos
export const quedan = (l: Luchador) => l.exitos.criticos + l.exitos.normales

export function jugadasPosibles(l: Lucha): Jugada[] {
  if (l.acabada) return []
  const yo = l.bandos[l.turno], otro = l.bandos[1 - l.turno]
  const js: Jugada[] = []
  for (const dado of ['critico', 'normal'] as Tipo[]) {
    if (!yo.exitos[clave(dado)]) continue
    js.push({ dado, hace: 'golpear' })
    // Brutal del rival: solo se le puede bloquear con críticos.
    if (dado === 'normal' && otro.reglas.brutal) continue
    if (dado === 'critico' && otro.exitos.criticos) js.push({ dado, hace: 'bloquear', contra: 'critico' })
    if (otro.exitos.normales) js.push({ dado, hace: 'bloquear', contra: 'normal' })
  }
  return js
}

export interface Suceso { lucha: Lucha; dano: number; choque: Tipo | null }

/** `resistencia` permite aplicar reducciones externas (por ejemplo, una tirada de aguante). */
export function resolverJugada(l: Lucha, j: Jugada, resistencia: (dano: number, bando: 0 | 1) => number = (x) => x): Suceso {
  const n: Lucha = structuredClone(l)
  const yo = n.bandos[n.turno], otro = n.bandos[1 - n.turno]
  yo.exitos[clave(j.dado)]--
  let dano = 0
  let choque: Tipo | null = null
  if (j.hace === 'golpear') {
    dano = yo.dano[j.dado === 'critico' ? 1 : 0]
    if (!yo.haGolpeado && yo.extraPrimero) dano += yo.extraPrimero
    yo.haGolpeado = true
    if (otro.aguante && j.dado === 'normal' && dano >= 3) { dano -= otro.aguante; if (!otro.cada) otro.aguante = 0 }
    dano = resistencia(dano, (1 - n.turno) as 0 | 1)
    otro.heridas = Math.max(0, otro.heridas - dano)
    if (j.dado === 'critico' && yo.reglas.choque && !yo.haChocado) {
      yo.haChocado = true
      if (otro.exitos.normales) { otro.exitos.normales--; choque = 'normal' }
      else if (otro.exitos.criticos) { otro.exitos.criticos--; choque = 'critico' }
    }
  } else otro.exitos[clave(j.contra!)]--
  if (otro.heridas <= 0 || quedan(yo) + quedan(otro) === 0) n.acabada = true
  else if (quedan(otro) > 0) n.turno = (1 - n.turno) as 0 | 1
  return { lucha: n, dano, choque }
}
