/** Traducción entre los datos de la app y las columnas de supabase/migraciones/002_cuentas.sql. */
import type { Lista, Partida } from '../motor/partida'
import { VERSION_FICHA, type Ficha } from '../motor/historial'
import { aligerar } from '../red/ligero'

export interface FilaBatalla { clave: string; nombre: string; modo: Ficha['modo']; contra: Ficha['contra']; nivel_ia: Ficha['nivelIA']; lado: Ficha['lado']; equipo: string; equipo_rival: string; rival: string; critica: string; mapa: string; estado: Ficha['estado']; resultado: Ficha['resultado']; turnos: number; puntos: number; puntos_rival: number; objetivos: number; bajas: number; bajas_sufridas: number; rev: number; iniciada_en: string; terminada_en: string | null; borrado_en: string | null; /** Detalle breve, desde la versión 3 del esquema */ resumen?: Ficha['resumen'] | Record<string, never>; schema_version: number; updated_at?: string; /** Solo dice si hay copia completa */ guardada?: unknown; partida?: unknown }
export interface FilaLista { id: string; nombre: string; equipo: string; agentes: Lista['agentes']; objetos: string[]; tactica: string | null; borrado_en: string | null; schema_version: number; updated_at?: string }
export interface FilaPerfil { id: string; alias: string; emblema: string; preferencias: Record<string, unknown>; schema_version: number; updated_at?: string }
export interface ListaLocal extends Lista { dueno: string | null; borrada: string | null }

const SENCILLO = /[^a-z0-9-]/g, simple = (s: string, n: number) => (s.toLowerCase().replace(SENCILLO, '-').slice(0, n) || 'otro')
/** `partida` solo se envía si procede: sin la clave, el servidor conserva la copia que tuviera. */
export function aFilaBatalla(f: Ficha, p: Partida | null | undefined): FilaBatalla {
  const fila: FilaBatalla = { clave: f.clave, nombre: f.nombre, modo: f.modo, contra: f.contra, nivel_ia: f.nivelIA, lado: f.lado, equipo: simple(f.equipo, 60), equipo_rival: simple(f.equipoRival, 60), rival: f.rival, critica: f.critica.slice(0, 40), mapa: f.mapa.slice(0, 40), estado: f.estado, resultado: f.resultado, turnos: f.turnos, puntos: f.puntos, puntos_rival: f.puntosRival, objetivos: f.objetivos, bajas: f.bajas, bajas_sufridas: f.bajasSufridas, rev: f.rev, iniciada_en: f.iniciada, terminada_en: f.terminada, borrado_en: f.borrada, schema_version: VERSION_FICHA, ...(f.resumen ? { resumen: f.resumen } : {}) }
  // Los textos leídos de un PDF no salen del dispositivo: la copia viaja con las cifras y nombres.
  if (p !== undefined) fila.partida = p && { ...p, equipos: p.equipos.map(aligerar) }
  return fila
}
export const deFilaBatalla = (r: FilaBatalla, dueno: string): Ficha => ({ schemaVersion: r.schema_version, clave: r.clave, nombre: r.nombre, modo: r.modo, contra: r.contra, nivelIA: r.nivel_ia, lado: r.lado, equipo: r.equipo, equipoRival: r.equipo_rival, rival: r.rival, critica: r.critica, mapa: r.mapa, estado: r.estado, resultado: r.resultado, turnos: r.turnos, puntos: r.puntos, puntosRival: r.puntos_rival, objetivos: r.objetivos, bajas: r.bajas, bajasSufridas: r.bajas_sufridas, rev: r.rev, iniciada: r.iniciada_en, terminada: r.terminada_en, borrada: r.borrado_en, dueno, guardada: r.guardada !== null && r.guardada !== undefined, ...(r.resumen && 'pv' in r.resumen ? { resumen: r.resumen as Ficha['resumen'] } : {}) })
export const aFilaLista = (l: ListaLocal): FilaLista => ({ id: l.id, nombre: l.nombre.trim().slice(0, 60) || 'Lista', equipo: simple(l.equipo, 60), agentes: l.agentes, objetos: l.objetos, tactica: l.tactica ?? null, borrado_en: l.borrada, schema_version: 1 })
export const deFilaLista = (r: FilaLista, dueno: string): ListaLocal => ({ schemaVersion: r.schema_version, id: r.id, nombre: r.nombre, equipo: r.equipo, agentes: r.agentes, objetos: r.objetos, tactica: r.tactica ?? undefined, dueno, borrada: r.borrado_en })
