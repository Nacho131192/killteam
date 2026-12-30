import { useSyncExternalStore } from 'react'
import type { Equipo, FichaCatalogo } from '../tipos'
import catalogoJson from '../data/catalogo.json'
import { poner, quitar, todos } from './bd'

// Cada JSON de src/data/equipos se integra solo: basta con añadir el archivo.
const modulos = import.meta.glob<{ default: unknown }>('../data/equipos/*.json', { eager: true })
export const catalogo = catalogoJson as FichaCatalogo[]
const integrados = new Map(Object.values(modulos).map((m) => { const e = m.default as Equipo; return [e.id, e] }))
let mapa = new Map(integrados)
const oyentes = new Set<() => void>()
const publicar = (m: Map<string, Equipo>) => { mapa = m; oyentes.forEach((f) => f()) }

export async function cargarEquipos() {
  try { const g = await todos<Equipo>('equipos'); if (g.length) publicar(new Map([...mapa, ...g])) } catch { /* solo integrados */ }
}
export const integrado = (id: string) => integrados.get(id)
export const equipos = () => mapa
export const useEquipos = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, equipos)
export async function guardarEquipo(e: Equipo) { publicar(new Map(mapa).set(e.id, e)); await poner('equipos', e.id, e).catch(() => {}) }
/** Quita la versión local; si el equipo venía integrado, vuelve a verse el original. */
export async function borrarEquipo(id: string) {
  const m = new Map(mapa), base = integrados.get(id)
  if (base) m.set(id, base); else m.delete(id)
  publicar(m)
  await quitar('equipos', id).catch(() => {})
}
export function esEquipo(x: unknown): x is Equipo {
  const e = x as Equipo
  return !!e && typeof e.id === 'string' && typeof e.nombre === 'string' && Array.isArray(e.agentes) && e.agentes.length > 0 && e.agentes.every((a) => a && typeof a.id === 'string' && Array.isArray(a.armas) && Number(a.heridas) > 0) && Array.isArray(e.ardides) && Array.isArray(e.equipo) && !!e.composicion
}
