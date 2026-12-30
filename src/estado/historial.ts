import { useSyncExternalStore } from 'react'
import { fichar, type Ficha } from '../motor/historial'
import type { Lado } from '../tipos'
import { leerPartida, nuevoId, type Lista, type Partida } from '../motor/partida'
import type { ListaLocal } from '../cuenta/filas'
import { guardarLocal, leerLocal } from './ajustes'
import { archivadas, partidaActual, ponerAlArchivar, suscribir } from './partida'

/** Historial y listas de este dispositivo. Cada cosa sabe de qué cuenta es; lo jugado sin cuenta no es de nadie. */
const FICHAS = 'hyc.historial', LISTAS = 'hyc.listas', TOPE = 500
interface Estado { fichas: Ficha[]; listas: ListaLocal[]; dueno: string | null }
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16))
/** Las listas anteriores a las cuentas no tenían dueño ni un identificador válido en la nube. */
const migrarListas = (xs: unknown): ListaLocal[] => (Array.isArray(xs) ? xs : []).filter((l): l is Lista => !!l && Array.isArray(l.agentes) && Array.isArray(l.objetos) && typeof l.equipo === 'string').map((l) => ({ dueno: null, borrada: null, schemaVersion: 1, ...l, id: /^[0-9a-f-]{36}$/.test(l.id) ? l.id : uuid() }))
const migrarFichas = (xs: unknown): Ficha[] => (Array.isArray(xs) ? xs : []).filter((f): f is Ficha => !!f && typeof f.clave === 'string' && typeof f.schemaVersion === 'number')
let estado: Estado = { fichas: migrarFichas(leerLocal(FICHAS, [])), listas: migrarListas(leerLocal(LISTAS, [])), dueno: null }
const oyentes = new Set<() => void>()
const poner = (c: Partial<Estado>) => { estado = { ...estado, ...c }; oyentes.forEach((f) => f()) }
if (estado.listas.length) guardarLocal(LISTAS, estado.listas)
window.addEventListener('storage', (e) => { if (e.key === FICHAS) poner({ fichas: migrarFichas(leerLocal(FICHAS, [])) }); if (e.key === LISTAS) poner({ listas: migrarListas(leerLocal(LISTAS, [])) }) })
export const useHistorial = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => estado)
export const historial = () => estado
export const ponerDueno = (dueno: string | null) => { if (estado.dueno !== dueno) poner({ dueno }) }
export function ponerFichas(fichas: Ficha[]) {
  // Al llegar al tope se sueltan primero las que ya están a salvo en la nube o son más viejas.
  const xs = [...fichas].sort((a, b) => b.iniciada.localeCompare(a.iniciada)).slice(0, TOPE)
  guardarLocal(FICHAS, xs); poner({ fichas: xs })
}
export const ponerListas = (listas: ListaLocal[]) => { const ok = guardarLocal(LISTAS, listas); poner({ listas }); return ok }
/** Lo que ve quien usa la app ahora: lo de su cuenta y lo que se jugó aquí sin cuenta. */
export const visible = (x: { dueno: string | null; borrada: string | null }, dueno: string | null) => !x.borrada && (x.dueno === dueno || x.dueno === null)

let alCambiar: (que: string, ya: boolean) => void = () => {}
/** La cuenta se engancha aquí para enterarse de qué hay que subir. */
export const alApuntar = (f: typeof alCambiar) => { alCambiar = f }

/* ── batallas ── */
let ladoOnline: (p: Partida) => Lado | null = () => null
export const ponerLadoOnline = (f: typeof ladoOnline) => { ladoOnline = f }
export function registrar(p: Partida, subir = true) {
  if (p.instruccion || p.fase === 'despliegue') return
  const i = estado.fichas.findIndex((f) => f.clave === p.id), vieja = estado.fichas[i], online = ladoOnline(p), f = fichar(p, online, vieja ? vieja.dueno : estado.dueno)
  if (vieja) {
    // Si la sala ya se ha cerrado, la batalla sigue siendo online y desde el mismo bando.
    if (online === null && vieja.contra === 'online') Object.assign(f, fichar(p, vieja.lado, vieja.dueno))
    if (vieja.terminada && f.terminada) f.terminada = vieja.terminada
    f.guardada = f.guardada || archivadas().some((a) => a.id === p.id)
    f.borrada = null
    const { rev: _, terminada: __, ...a } = vieja, { rev: ___, terminada: ____, ...b } = f
    if (JSON.stringify(a) === JSON.stringify(b) && vieja.rev === f.rev && !vieja.borrada) return
  }
  ponerFichas(vieja ? estado.fichas.map((x, j) => (j === i ? f : x)) : [f, ...estado.fichas])
  if (subir && f.dueno) alCambiar(`b:${f.clave}`, true)
}
export function borrarFicha(clave: string) {
  const f = estado.fichas.find((x) => x.clave === clave)
  if (!f) return
  // Con cuenta queda una marca hasta que la nube también la borre.
  if (f.dueno) { ponerFichas(estado.fichas.map((x) => (x.clave === clave ? { ...x, borrada: new Date().toISOString(), guardada: false } : x))); alCambiar(`b:${clave}`, true) } else ponerFichas(estado.fichas.filter((x) => x.clave !== clave))
}
/** Copia completa para la nube: la batalla en curso o la archivada. Terminada y sin archivar, no hace falta. */
export function copiaDe(f: Ficha): Partida | null | undefined {
  const p = partidaActual()
  if (p?.id === f.clave && f.estado === 'en-curso') return p
  const a = archivadas().find((x) => x.id === f.clave)
  return a ? a.partida : f.estado === 'terminada' ? null : undefined
}
/** Vigila la mesa: apunta al empezar, al cerrar cada punto y al terminar; entre medias, sin prisa. */
export function vigilarMesa() {
  ponerAlArchivar((p) => registrar(p))
  let hito = '', reloj = 0, subida = 0, ultima: Partida | null = null
  const volcar = (subir: boolean) => { clearTimeout(reloj); reloj = 0; if (ultima) registrar(ultima, subir) }
  suscribir(() => {
    const p = partidaActual()
    if (!p || p.instruccion || p === ultima) return
    if (ultima && ultima.id !== p.id) volcar(true)
    ultima = p
    const h = `${p.id}|${p.punto}|${p.fase === 'fin'}|${p.fase === 'despliegue'}`
    if (h !== hito) { hito = h; subida = Date.now(); volcar(true); return }
    if (!reloj) reloj = window.setTimeout(() => { const toca = Date.now() - subida > 45000; if (toca) subida = Date.now(); volcar(toca) }, 1500)
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden) volcar(true) })
}

/* ── listas ── */
export function guardarLista(l: Omit<Lista, 'id'> & { id?: string }): boolean {
  const id = l.id ?? uuid(), vieja = estado.listas.find((x) => x.id === id), n: ListaLocal = { schemaVersion: 1, ...l, id, dueno: vieja ? vieja.dueno : estado.dueno, borrada: null }
  const ok = ponerListas([n, ...estado.listas.filter((x) => x.id !== id)].slice(0, 120))
  if (n.dueno) alCambiar(`l:${id}`, true)
  return ok
}
export function borrarLista(id: string) {
  const l = estado.listas.find((x) => x.id === id)
  if (!l) return
  if (l.dueno) { ponerListas(estado.listas.map((x) => (x.id === id ? { ...x, borrada: new Date().toISOString() } : x))); alCambiar(`l:${id}`, true) } else ponerListas(estado.listas.filter((x) => x.id !== id))
}
/** Pasa a la cuenta lo que se hizo aquí sin iniciar sesión. */
export function adoptar(dueno: string): number {
  const fs = estado.fichas.filter((f) => f.dueno === null && !f.borrada), ls = estado.listas.filter((l) => l.dueno === null && !l.borrada)
  ponerFichas(estado.fichas.map((f) => (fs.includes(f) ? { ...f, dueno } : f))); ponerListas(estado.listas.map((l) => (ls.includes(l) ? { ...l, dueno } : l)))
  fs.forEach((f) => alCambiar(`b:${f.clave}`, false)); ls.forEach((l) => alCambiar(`l:${l.id}`, false)); alCambiar('', true)
  return fs.length + ls.length
}
/** Quita de este dispositivo lo de una cuenta. En la nube sigue igual. */
export function retirar(dueno: string) { ponerFichas(estado.fichas.filter((f) => f.dueno !== dueno)); ponerListas(estado.listas.filter((l) => l.dueno !== dueno)) }
export { leerPartida, nuevoId }
