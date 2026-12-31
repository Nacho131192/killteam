/** Ficha breve de cada batalla y totales del jugador. Los totales se calculan igual que en el servidor (002_cuentas.sql). */
import type { Lado } from '../tipos'
import { estadisticas } from './resumen'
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
  /** Detalle de una batalla terminada, para el perfil */
  resumen?: ResumenFicha
}
/** Puntos por operación (crítica, táctica, bajas y primaria), propios y del rival, y lo que hizo el comando. */
export interface ResumenFicha { pv: [number[], number[]]; dano: [number, number]; disparos: number; combates: number; pulgadas: number; pm: number; mejor: { nombre: string; dano: number } | null; pie: [number, number]; de: [number, number]; tactica: string; primaria: string | null; porPunto: [number[], number[]]; minutos: number | null }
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
    ...(fin && lado !== null ? { resumen: resumir(p, lado, ahora) } : {}),
  }
}
function resumir(p: Partida, l: Lado, ahora: string): ResumenFicha {
  const r = otro(l), e = estadisticas(p), pv = (x: Lado) => { const m = marcador(p, x); return [m.critica, m.tactica, m.bajas, m.primaria] }, us = (x: Lado) => p.unidades.filter((u) => u.lado === x), min = Math.round((Date.parse(ahora) - Date.parse(p.creada)) / 60000)
  return { pv: [pv(l), pv(r)], dano: [e[l].dano, e[r].dano], disparos: e[l].disparos, combates: e[l].combates, pulgadas: e[l].pulgadas, pm: e[l].pmGastados, mejor: e[l].mejor && { nombre: e[l].mejor!.nombre.slice(0, 60), dano: e[l].mejor!.dano }, pie: [us(l).filter((u) => !u.caida).length, us(r).filter((u) => !u.caida).length], de: [us(l).length, us(r).length], tactica: p.bandos[l].tactica, primaria: p.bandos[l].primaria, porPunto: [l, r].map((x) => p.bandos[x].pv.critica.map((n, i) => n + p.bandos[x].pv.tactica[i])) as [number[], number[]], minutos: min > 0 && min < 600 ? min : null }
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

/** Lo que ha hecho el jugador con un equipo, contra un rival o en un modo. */
export interface Tramo { partidas: number; victorias: number; empates: number; derrotas: number; puntos: number; puntosRival: number; bajas: number; bajasSufridas: number; objetivos: number }
const tramo = (): Tramo => ({ partidas: 0, victorias: 0, empates: 0, derrotas: 0, puntos: 0, puntosRival: 0, bajas: 0, bajasSufridas: 0, objetivos: 0 })
export interface Hoja { total: Tramo; turnos: number; facciones: [string, Tramo][]; niveles: Partial<Record<Nivel, Tramo>>; online: Tramo; mesa: Tramo; /** Resultados del más antiguo al más reciente */ forma: { clave: string; resultado: Resultado; dif: number; equipo: string; rival: string; fecha: string }[]; /** Victorias seguidas ahora y la mejor racha */ racha: number; mejorRacha: number; mejorVictoria: Ficha | null; dano: number; minutos: number }
/** Hoja de servicio completa, calculada con las batallas terminadas. */
export function hoja(fs: Ficha[]): Hoja {
  const h: Hoja = { total: tramo(), turnos: 0, facciones: [], niveles: {}, online: tramo(), mesa: tramo(), forma: [], racha: 0, mejorRacha: 0, mejorVictoria: null, dano: 0, minutos: 0 }, por = new Map<string, Tramo>()
  for (const f of [...fs].filter((x) => x.estado === 'terminada' && x.lado !== null && !x.borrada && x.resultado).sort((a, b) => (a.terminada ?? a.iniciada).localeCompare(b.terminada ?? b.iniciada))) {
    if (!por.has(f.equipo)) por.set(f.equipo, tramo())
    const rival = f.contra === 'ia' && f.nivelIA ? (h.niveles[f.nivelIA] ??= tramo()) : f.contra === 'online' ? h.online : h.mesa
    for (const t of [h.total, por.get(f.equipo)!, rival]) { t.partidas++; t[f.resultado === 'victoria' ? 'victorias' : f.resultado === 'empate' ? 'empates' : 'derrotas']++; t.puntos += f.puntos; t.puntosRival += f.puntosRival; t.bajas += f.bajas; t.bajasSufridas += f.bajasSufridas; t.objetivos += f.objetivos }
    h.turnos += f.turnos; h.dano += f.resumen?.dano?.[0] ?? 0; h.minutos += f.resumen?.minutos ?? 0
    h.racha = f.resultado === 'victoria' ? h.racha + 1 : 0
    h.mejorRacha = Math.max(h.mejorRacha, h.racha)
    if (f.resultado === 'victoria' && (!h.mejorVictoria || f.puntos - f.puntosRival > h.mejorVictoria.puntos - h.mejorVictoria.puntosRival)) h.mejorVictoria = f
    h.forma.push({ clave: f.clave, resultado: f.resultado!, dif: f.puntos - f.puntosRival, equipo: f.equipo, rival: f.equipoRival, fecha: f.terminada ?? f.iniciada })
  }
  h.facciones = [...por].sort((a, b) => b[1].partidas - a[1].partidas || b[1].victorias - a[1].victorias)
  return h
}
export const porcentaje = (t: Tramo) => (t.partidas ? Math.round((t.victorias / t.partidas) * 100) : 0)
