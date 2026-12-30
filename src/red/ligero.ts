import type { Equipo } from '../tipos'
import type { Partida } from '../motor/partida'

/**
 * Los equipos leídos de un PDF viajan sin sus textos: solo cifras, nombres y reglas de arma.
 * Quien también tenga ese PDF importado ve los textos completos de su propia copia.
 */
export function aligerar(e: Equipo): Equipo {
  if (e.origen === 'integrado') return e
  const mudo = <T extends { texto: string }>(x: T): T => ({ ...x, texto: '' })
  return { ...e, avisos: undefined, composicion: { ...e.composicion, notas: [] }, reglas: e.reglas.map(mudo), ardides: e.ardides.map(mudo), equipo: e.equipo.map(mudo), agentes: e.agentes.map((a) => ({ ...a, habilidades: a.habilidades.map(mudo), acciones: a.acciones.map(mudo) })) }
}
export const hidratar = (e: Equipo, locales: Map<string, Equipo>): Equipo => {
  const l = locales.get(e.id)
  return l && e.agentes.every((a) => l.agentes.some((b) => b.id === a.id)) && (l.origen === 'integrado') === (e.origen === 'integrado') ? l : e
}
/** Los equipos no cambian durante la batalla: el estado viaja sin ellos. */
export const sinEquipos = (p: Partida) => ({ ...p, equipos: [] }) as unknown
export const conEquipos = (estado: unknown, equipos: [Equipo, Equipo]): Partida => ({ ...(estado as Partida), equipos })
