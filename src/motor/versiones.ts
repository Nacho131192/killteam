/**
 * Versiones de los datos y de las partidas guardadas.
 * Lo antiguo se migra paso a paso; lo que viene de una versión posterior no se toca ni se borra: se avisa.
 */
import type { Equipo } from '../tipos'

export const VERSION_PARTIDA = 4
export const VERSION_EQUIPO = 1
export const VERSION_DATOS = 1

export type Leido<T> = { ok: true; valor: T; migrado: boolean } | { ok: false; motivo: 'nueva' | 'rota'; version: number | null }
type Suelto = Record<string, any>
const conDobles = (e: Suelto) => (!Array.isArray(e?.reglas) ? e : { ...e, reglas: e.reglas.map((r: Suelto) => (r.doble ? r : /^astartes/i.test(r.nombre) ? { ...r, reacciona: true, doble: { combatir: true, disparar: { arma: 'bolter|psiquica', distintas: 'psiquica' } } } : /^fuego r[aá]pido/i.test(r.nombre) ? { ...r, doble: { disparar: { ambas: '^(pistola bolter|pistola laser potenciada|rifle laser potenciado)', sinMover: true } } } : r)) })
/** Cada paso recibe los datos en esa versión y los deja en la siguiente. */
const PASOS_PARTIDA: Record<number, (o: Suelto) => Suelto> = {
  // 2: los ataques pasan a vivir dentro de la batalla.
  1: (o) => ({ ...o, version: 2, asalto: null, rastro: null, tirada: null, rev: 0 }),
  // 3: el número de versión se llama schemaVersion, como en el resto de los datos.
  2: ({ version: _, ...o }) => ({ ...o, schemaVersion: 3 }),
  // 4: repetir Disparar o Combatir deja de reconocerse por el nombre de la regla y pasa a ser un dato del equipo.
  3: (o) => ({ ...o, schemaVersion: 4, equipos: Array.isArray(o.equipos) ? o.equipos.map(conDobles) : o.equipos }),
}
const versionDe = (o: Suelto): number | null => { const v = o.schemaVersion ?? o.version; return Number.isInteger(v) && v >= 1 ? v : null }

/** Lleva una partida de cualquier versión conocida a la actual. No comprueba su contenido: de eso se ocupa el motor. */
export function migrarPartida(x: unknown): Leido<Suelto> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { ok: false, motivo: 'rota', version: null }
  let o = structuredClone(x) as Suelto
  const de = versionDe(o)
  if (de === null) return { ok: false, motivo: 'rota', version: null }
  if (de > VERSION_PARTIDA) return { ok: false, motivo: 'nueva', version: de }
  for (let v = de; v < VERSION_PARTIDA; v++) o = PASOS_PARTIDA[v](o)
  return { ok: true, valor: o, migrado: de < VERSION_PARTIDA }
}
/** Equipos importados o exportados: los anteriores a schemaVersion ya tienen el formato 1. */
export function migrarEquipo(x: unknown): Leido<Equipo> {
  const e = x as Equipo
  if (!e || typeof e !== 'object') return { ok: false, motivo: 'rota', version: null }
  const v = e.schemaVersion ?? 1
  if (!Number.isInteger(v) || v < 1) return { ok: false, motivo: 'rota', version: null }
  if (v > VERSION_EQUIPO) return { ok: false, motivo: 'nueva', version: v }
  return { ok: true, valor: { ...e, schemaVersion: VERSION_EQUIPO }, migrado: e.schemaVersion === undefined }
}
export const explicar = (l: { motivo: 'nueva' | 'rota' }, que = 'Esta batalla') => (l.motivo === 'nueva' ? `${que} se guardó con una versión más nueva de la app. Recarga la página para actualizarla; no se ha borrado nada.` : `${que} está dañada o no es de esta app.`)
