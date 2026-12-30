/** Ficha breve de cada batalla y totales del jugador. Los totales se calculan igual que en el servidor (002_cuentas.sql). */
import type { Lado } from '../tipos'
import { marcador, otro, type Nivel, type Partida } from './partida'

export const VERSION_FICHA = 1
export type Contra = 'ia' | 'persona' | 'online'
export type Resultado = 'victoria' | 'derrota' | 'empate'
export interface Ficha {
  schemaVersion: number
  /** El id de la partida: guardarla dos veces nunca la duplica */
  clave: string
  nombre: string
  modo: Partida['modo']
  contra: Contra
  nivelIA: Nivel | null
  lado: Lado | null
  equipo: string
  equipoRival: string
  rival: string
  critica: string
  mapa: string
  estado: 'en-curso' | 'terminada'
  resultado: Resultado | null
  /** Puntos de inflexión jugados */
  turnos: number
  puntos: number
  puntosRival: number
  objetivos: number
  bajas: number
  bajasSufridas: number
  rev: number
  iniciada: string
  terminada: string | null
  /** Marca de borrado, hasta que el servidor lo sepa */
  borrada: string | null
  /** Cuenta a la que pertenece; null si se jugó sin iniciar sesión */
  dueno: string | null
  /** Hay una copia completa que se puede abrir (aquí o en la nube) */
  guardada: boolean
}
/** Bando con el que se cuenta la batalla. Sin nadie identificado (dos IA, o «no contarla») queda en null. */
export function ladoPropio(p: Partida, online: Lado | null): Lado | null {
  if (online !== null) return online
  if (p.ias) return p.ias[0] && p.ias[1] ? null : p.ias[0] ? 1 : 0
  return p.cuenta === undefined ? 0 : p.cuenta
}
export function fichar(p: Partida, online: Lado | null, dueno: string | null, ahora = new Date().toISOString()): Ficha {
  const lado = ladoPropio(p, online), l = lado ?? 0, r = otro(l), fin = p.fase === 'fin', m = marcador(p, l), n = marcador(p, r), nivelIA = p.ias?.[r] ?? null
  const caidos = (x: Lado) => p.unidades.filter((u) => u.lado === x && u.caida).length
  return {
    schemaVersion: VERSION_FICHA, clave: p.id, nombre: p.nombre.slice(0, 120) || 'Batalla', modo: p.modo, contra: online !== null ? 'online' : p.ias ? 'ia' : 'persona', nivelIA, lado,
    equipo: p.equipos[l].id, equipoRival: p.equipos[r].id, rival: p.bandos[r].nombre.slice(0, 60), critica: p.critica, mapa: p.mapa, estado: fin ? 'terminada' : 'en-curso',
    resultado: !fin || lado === null ? null : m.total > n.total ? 'victoria' : m.total < n.total ? 'derrota' : 'empate',
    turnos: fin ? 4 : p.punto, puntos: m.total, puntosRival: n.total, objetivos: m.critica, bajas: caidos(r), bajasSufridas: caidos(l), rev: p.rev, iniciada: p.creada, terminada: fin ? ahora : null, borrada: null, dueno, guardada: !fin,
  }
}
export interface Cuenta2 { partidas: number; victorias: number }
export interface Totales { partidas: number; victorias: number; derrotas: number; empates: number; turnos: number; objetivos: number; puntos: number; bajas: number; bajasSufridas: number; facciones: Record<string, Cuenta2>; rivales: Record<string, Cuenta2> }
export const sinTotales = (): Totales => ({ partidas: 0, victorias: 0, derrotas: 0, empates: 0, turnos: 0, objetivos: 0, puntos: 0, bajas: 0, bajasSufridas: 0, facciones: {}, rivales: {} })
export function totales(fs: Ficha[]): Totales {
  const t = sinTotales()
  for (const f of fs) {
    if (f.estado !== 'terminada' || f.lado === null || f.borrada) continue
    t.partidas++; t.turnos += f.turnos; t.objetivos += f.objetivos; t.puntos += f.puntos; t.bajas += f.bajas; t.bajasSufridas += f.bajasSufridas
    if (f.resultado === 'victoria') t.victorias++; else if (f.resultado === 'derrota') t.derrotas++; else if (f.resultado === 'empate') t.empates++
    for (const [m, k] of [[t.facciones, f.equipo], [t.rivales, f.nivelIA ?? f.contra]] as const) { const x = (m[k] ??= { partidas: 0, victorias: 0 }); x.partidas++; if (f.resultado === 'victoria') x.victorias++ }
  }
  return t
}
