import { pedirDentro } from './acceso'
import type { FilaBatalla, FilaLista, FilaPerfil } from './filas'

export interface TotalesNube { partidas: number; victorias: number; derrotas: number; empates: number; turnos: number; objetivos: number; puntos: number; bajas: number; bajas_sufridas: number; facciones: Record<string, { partidas: number; victorias: number }>; rivales: Record<string, { partidas: number; victorias: number }> }
/** Lo que el sincronizador necesita del servidor. Las pruebas lo sustituyen por un Postgres en memoria. */
export interface Nube {
  asegurar(alias?: string): Promise<{ perfil: FilaPerfil; totales: TotalesNube }>
  batallas(desde: string | null): Promise<FilaBatalla[]>
  listas(desde: string | null): Promise<FilaLista[]>
  subirBatalla(f: FilaBatalla): Promise<FilaBatalla>
  subirLista(f: FilaLista): Promise<FilaLista>
  subirPerfil(uid: string, c: Pick<FilaPerfil, 'alias' | 'emblema' | 'preferencias'>): Promise<FilaPerfil>
  partida(clave: string): Promise<unknown>
  borrarTodo(): Promise<void>
}
const COLUMNAS = 'clave,nombre,modo,contra,nivel_ia,lado,equipo,equipo_rival,rival,critica,mapa,estado,resultado,turnos,puntos,puntos_rival,objetivos,bajas,bajas_sufridas,rev,iniciada_en,terminada_en,borrado_en,resumen,schema_version,updated_at,guardada:partida->schemaVersion'
const FUNDIR = { Prefer: 'resolution=merge-duplicates,return=representation' }, PAGINA = 200
async function paginas<T extends { updated_at?: string }>(ruta: string, desde: string | null): Promise<T[]> {
  const todo: T[] = []
  for (let n = 0; n < 10; n++) {
    const xs = await pedirDentro<T[]>(`${ruta}${desde ? `&updated_at=gte.${encodeURIComponent(desde)}` : ''}&order=updated_at.asc&limit=${PAGINA}&offset=${n * PAGINA}`)
    todo.push(...xs)
    if (xs.length < PAGINA) break
  }
  return todo
}
export const nubeSupabase: Nube = {
  asegurar: (alias) => pedirDentro('/rest/v1/rpc/hyc_asegurar_cuenta', { cuerpo: alias ? { p_alias: alias } : {} }),
  batallas: (desde) => paginas(`/rest/v1/matches?select=${COLUMNAS}`, desde),
  listas: (desde) => paginas('/rest/v1/roster_presets?select=id,nombre,equipo,agentes,objetos,tactica,borrado_en,schema_version,updated_at', desde),
  subirBatalla: async (f) => (await pedirDentro<FilaBatalla[]>(`/rest/v1/matches?on_conflict=user_id,clave&select=${COLUMNAS}`, { cuerpo: f, cabeceras: FUNDIR }))[0],
  subirLista: async (f) => (await pedirDentro<FilaLista[]>('/rest/v1/roster_presets?on_conflict=id', { cuerpo: f, cabeceras: FUNDIR }))[0],
  subirPerfil: async (uid, c) => (await pedirDentro<FilaPerfil[]>(`/rest/v1/profiles?id=eq.${uid}`, { metodo: 'PATCH', cuerpo: c, cabeceras: { Prefer: 'return=representation' } }))[0],
  partida: async (clave) => (await pedirDentro<{ partida: unknown }[]>(`/rest/v1/matches?clave=eq.${encodeURIComponent(clave)}&select=partida`))[0]?.partida ?? null,
  borrarTodo: () => pedirDentro('/rest/v1/rpc/hyc_borrar_datos', { cuerpo: {} }),
}
