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
  /** Daño desde el que cuenta el aguante, si vale también contra críticos y lo mínimo que hace un golpe */
  umbral?: number
  aguanteCrit?: boolean
  minimo?: number
  /** El primer golpe que recibe hace la mitad */
  mitad?: boolean
  /** Golpes normales que anula, y críticos que hacen su daño normal */
  anula?: number
  rebaja?: number
  /** Golpes de cualquier clase que no hacen nada */
  anulaMayor?: number
  /** Un golpe suyo da paso a otro sin esperar al rival. «normal»: ese segundo gasta antes un normal */
  doblete?: 'si' | 'normal' | 'toca'
  bloqueoMejor?: boolean
  /** Sus normales pueden bloquear críticos */
  duelista?: boolean
  /** Todos sus bloqueos pueden quitar dos */
  bloqueaDos?: boolean
  noBloquea?: boolean
  /** Tras su primer golpe no resuelve ninguno más */
  unico?: boolean
  /** Daño de más del crítico */
  critMas?: number
}
export interface Lucha { bandos: [Luchador, Luchador]; turno: 0 | 1; acabada: boolean; /** Nadie puede bloquear */ sinBloqueo?: boolean }
export type Tipo = 'critico' | 'normal'
export interface Jugada { dado: Tipo; hace: 'golpear' | 'bloquear'; contra?: Tipo; /** Quita además este otro */ y?: Tipo }

const clave = (t: Tipo) => (t === 'critico' ? 'criticos' : 'normales') as keyof Exitos
export const quedan = (l: Luchador) => l.exitos.criticos + l.exitos.normales

export function jugadasPosibles(l: Lucha): Jugada[] {
  if (l.acabada) return []
  const yo = l.bandos[l.turno], otro = l.bandos[1 - l.turno]
  const js: Jugada[] = []
  for (const dado of ['critico', 'normal'] as Tipo[]) {
    if (!yo.exitos[clave(dado)]) continue
    if (yo.doblete === 'toca' && dado === 'critico' && yo.exitos.normales) continue
    js.push({ dado, hace: 'golpear' })
    if (l.sinBloqueo || yo.noBloquea || yo.doblete === 'toca') continue
    // Brutal del rival: solo se le puede bloquear con críticos.
    if (dado === 'normal' && otro.reglas.brutal) continue
    if (dado === 'critico' && otro.exitos.criticos) js.push({ dado, hace: 'bloquear', contra: 'critico' })
    if (otro.exitos.normales) js.push({ dado, hace: 'bloquear', contra: 'normal' })
    if ((yo.bloqueoMejor || yo.duelista) && dado === 'normal' && otro.exitos.criticos) js.push({ dado, hace: 'bloquear', contra: 'critico' })
    if ((yo.bloqueoMejor && dado === 'critico') || yo.bloqueaDos) {
      const c = otro.exitos.criticos, n = otro.exitos.normales
      if (dado === 'critico' && c > 1) js.push({ dado, hace: 'bloquear', contra: 'critico', y: 'critico' })
      if (dado === 'critico' && c && n) js.push({ dado, hace: 'bloquear', contra: 'critico', y: 'normal' })
      if (n > 1) js.push({ dado, hace: 'bloquear', contra: 'normal', y: 'normal' })
    }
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
    const critico = j.dado === 'critico' && !otro.rebaja
    if (j.dado === 'critico' && otro.rebaja) otro.rebaja--
    dano = yo.dano[critico ? 1 : 0] + (critico ? (yo.critMas ?? 0) : 0)
    if (!yo.haGolpeado && yo.extraPrimero) dano += yo.extraPrimero
    yo.haGolpeado = true
    if (!critico && otro.anula && dano > 0) { otro.anula--; dano = 0 }
    if (otro.anulaMayor && dano > 0) { otro.anulaMayor--; dano = 0 }
    if (otro.aguante && (!critico || otro.aguanteCrit) && dano >= (otro.umbral ?? 3)) { dano = Math.max(Math.min(dano, otro.minimo ?? 0), dano - otro.aguante); if (!otro.cada) otro.aguante = 0 }
    if (otro.mitad && dano > 0) { otro.mitad = false; dano = Math.max(Math.min(2, dano), Math.ceil(dano / 2)) }
    dano = resistencia(dano, (1 - n.turno) as 0 | 1)
    otro.heridas = Math.max(0, otro.heridas - dano)
    if (j.dado === 'critico' && yo.reglas.choque && !yo.haChocado) {
      yo.haChocado = true
      if (otro.exitos.normales) { otro.exitos.normales--; choque = 'normal' }
      else if (otro.exitos.criticos) { otro.exitos.criticos--; choque = 'critico' }
    }
  } else { otro.exitos[clave(j.contra!)]--; if (j.y) otro.exitos[clave(j.y)]-- }
  if (j.hace === 'golpear' && yo.unico) yo.exitos = { criticos: 0, normales: 0 }
  const sigue = j.hace === 'golpear' && (yo.doblete === 'si' || yo.doblete === 'normal') && quedan(yo) > 0
  if (yo.doblete && (j.hace === 'golpear' || yo.doblete === 'si')) yo.doblete = sigue ? 'toca' : undefined
  if (otro.heridas <= 0 || quedan(yo) + quedan(otro) === 0) n.acabada = true
  else if (sigue) n.turno = l.turno
  else if (quedan(otro) > 0) n.turno = (1 - n.turno) as 0 | 1
  return { lucha: n, dano, choque }
}
