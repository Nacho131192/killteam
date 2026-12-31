import { useSyncExternalStore } from 'react'
import type { Equipo } from '../tipos'
import { aplicar, leerPartida, rechazo, sanear, type Partida, type Suceso } from '../motor/partida'
import { explicar } from '../motor/versiones'
import { compararPartidas } from '../motor/animaciones'
import { sonar, sonarTirada, type Sonido } from '../audio/sonido'
import { guardarLocal, leerLocal } from './ajustes'

const ACTUAL = 'hyc.partida', ARCHIVO = 'hyc.archivo', RESCATE = 'hyc.rescate', PASOS = 60

/** Paso anterior y quién hizo la jugada que vino después: así Deshacer salta de una vez lo que hizo la IA. */
interface Paso { p: Partida; ia: boolean }
interface Estado { partida: Partida | null; pasado: Paso[]; futuro: { partida: Partida; pasado: Paso[] }[]; aviso: string | null }
let estado: Estado = { partida: null, pasado: [], futuro: [], aviso: null }
const oyentes = new Set<() => void>()
const poner = (e: Partial<Estado>) => { estado = { ...estado, ...e }; oyentes.forEach((f) => f()) }

const cruda = leerLocal<unknown>(ACTUAL, null)
if (cruda) {
  const l = leerPartida(cruda)
  if (l.ok) { estado.partida = l.valor; if (l.migrado) guardarLocal(ACTUAL, l.valor) }
  // Lo que no se entiende se aparta antes de que otra batalla ocupe su sitio.
  else { guardarLocal(RESCATE, cruda); estado.aviso = explicar(l) }
}
/**
 * Una batalla a medias guarda las fichas de cuando empezó. Si los equipos vienen con la app, se cambian por los de esta versión para que
 * sus reglas nuevas también valgan; la mesa, las heridas y las decisiones no se tocan. Si algo no encaja, se queda como estaba.
 */
export function alDia(p: Partida, integrados: Equipo[]): Partida {
  const nuevos = p.equipos.map((e, l) => {
    const n = e.origen === 'integrado' ? integrados.find((x) => x.id === e.id) : undefined
    return n && p.unidades.every((u) => u.lado !== l || n.agentes.some((a) => a.id === u.agente && (!u.opcion || a.opciones?.some((o) => o.id === u.opcion)))) ? n : e
  }) as Partida['equipos']
  return { ...p, equipos: nuevos }
}
if (estado.partida && estado.partida.fase !== 'fin') void import('./integrados').then((m) => { const p = estado.partida; if (p && p.fase !== 'fin' && !activo(p)) poner({ partida: alDia(p, m.default) }) }).catch(() => { /* sin conexión: sigue con las suyas */ })
/** Batalla que esta versión no sabe abrir, para poder exportarla tal cual. */
export const rescatada = () => leerLocal<unknown>(RESCATE, null)
export const olvidarRescate = () => { try { localStorage.removeItem(RESCATE) } catch { /* sin permiso */ } }

/** La sesión online se engancha aquí para enviar cada jugada. */
export interface Enlace { /** Solo atiende a esta batalla: las demás (tutorial, otra guardada) no se envían */ partida: string; jugada(s: Suceso): void; deshecho(): void; puede(s: Suceso, p: Partida): string | null }
let enlace: Enlace | null = null
export const enlazar = (e: Enlace | null) => { enlace = e }
const activo = (p: Partida | null) => (enlace && p && enlace.partida === p.id ? enlace : null)

export const usePartida = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => estado)
export const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
export const partidaActual = () => estado.partida
export const avisar = (aviso: string | null) => poner({ aviso })

let pendiente = 0
function persistir() {
  clearTimeout(pendiente)
  pendiente = window.setTimeout(() => { pendiente = 0; if (estado.partida && !estado.partida.instruccion && !guardarLocal(ACTUAL, estado.partida)) avisar('El navegador no deja guardar. Exporta la partida para no perderla.') }, 250)
}
// Al cerrar solo se guarda lo que estuviera a medias: así una pestaña atrasada no pisa a otra más reciente.
window.addEventListener('pagehide', () => { if (pendiente && estado.partida && !estado.partida.instruccion) guardarLocal(ACTUAL, estado.partida) })

// Si la misma batalla avanza en otra pestaña, esta se pone al día en vez de machacarla.
window.addEventListener('storage', (e) => {
  if (e.key !== ACTUAL || !e.newValue || !estado.partida || activo(estado.partida)) return
  try { const p = sanear(JSON.parse(e.newValue)); if (p && p.id === estado.partida.id && p.rev > estado.partida.rev) poner({ partida: p, pasado: [], futuro: [], aviso: 'Esta batalla ha avanzado en otra pestaña: ya está al día.' }) } catch { /* contenido ajeno */ }
})

const SONIDOS: Partial<Record<Suceso['t'], Sonido>> = {
  colocar: 'seleccionar', autodesplegar: 'mover', terminarDespliegue: 'fase', iniciativa: 'fase', gambito: 'mando', ardid: 'mando', activar: 'orden', reaccionar: 'orden', mover: 'mover',
  usar: 'mando', libre: 'orden', ceder: 'pulsar', curar: 'curar', tirada: 'dados', marcador: 'orden', orden: 'orden', pm: 'mando', primaria: 'mando', puntuar: 'victoria', cerrarPunto: 'fase', ficha: 'pulsar', efecto: 'pulsar', objetivo: 'pulsar', accion: 'pulsar', pasar: 'pulsar',
}
/** Dados ya vistos por los dos: en una batalla online no se vuelven a tirar deshaciendo. En la mesa física los apunta cada uno y se pueden corregir. */
export function conDados(s: Suceso, p: Partida): boolean {
  if (p.modo === 'mesa') return false
  if (s.t === 'asalto') { const c = s.cambio as { ataque?: unknown; defensa?: unknown; resistencia?: unknown; dados?: unknown; calor?: unknown }; return !!(c.ataque || c.defensa || c.resistencia || c.dados || c.calor) }
  if (s.t === 'activar') return s.veneno !== undefined || s.quema !== undefined
  return ['iniciativa', 'tirada', 'dano', 'tanda', 'destino'].includes(s.t)
}
/** Único camino para cambiar la partida: guarda el paso anterior, suena y persiste. */
export function hacer(s: Suceso, o: { agrupar?: boolean; mudo?: boolean; ia?: boolean } = {}) {
  const antes = estado.partida
  if (!antes) return false
  // Ningún control puede llevar la partida a un estado imposible: el motor tiene la última palabra.
  const no = rechazo(antes, s) ?? (o.ia ? null : vetoIA(antes, s)) ?? activo(antes)?.puede(s, antes) ?? null
  if (no) { if (!o.ia) { sonar('error'); avisar(`${no}.`) } return false }
  const p = aplicar(antes, s)
  const online = !!activo(antes)
  poner({ partida: p, futuro: [], pasado: online && conDados(s, antes) ? [] : o.agrupar && (online || estado.pasado.length) ? estado.pasado : [...estado.pasado.slice(-PASOS + 1), { p: antes, ia: !!o.ia }] })
  if (!o.mudo) {
    const caen = p.unidades.some((u, i) => u.caida && !antes.unidades[i]?.caida)
    const fin = p.fase === 'fin' && antes.fase !== 'fin'
    const cambia = p.fase !== antes.fase
    const id: Sonido | undefined = fin ? 'final' : caen ? 'baja' : s.t === 'dano' ? 'dano' : cambia ? 'fase' : s.t === 'accion' && s.id === 'combatir' ? undefined : SONIDOS[s.t]
    if (id === 'dados') sonarTirada(); else if (id) sonar(id)
  }
  activo(p)?.jugada(s)
  persistir()
  return true
}
/** Encadena los sucesos de una misma jugada: se deshacen juntos y, tras el primero, solo suenan los golpes. */
export function encadenar(xs: Suceso[], o: { agrupar?: boolean } = {}) {
  let n = 0
  for (const s of xs) {
    // Con daño encadenado, alguien puede haber caído ya: ese golpe sobra.
    if (s.t === 'dano' && estado.partida?.unidades.find((u) => u.id === s.unidad)?.caida) continue
    if (!hacer(s, { agrupar: o.agrupar || n > 0, mudo: (o.agrupar || n > 0) && s.t !== 'dano' })) return n > 0
    n++
  }
  return n > 0
}
/** Estado llegado del rival o de un paquete: se muestra con sus animaciones y sonidos, y no se puede deshacer desde aquí. */
export function recibir(p: Partida) {
  // Durante el tutorial, la batalla real espera aparte: se actualiza sin sacar a nadie de la práctica.
  if (estado.partida?.instruccion && !p.instruccion) { aparcada = p; guardarLocal(ACTUAL, p); return }
  const antes = estado.partida
  poner({ partida: p, pasado: [], futuro: [] })
  if (antes && antes.id === p.id) {
    const xs = compararPartidas(antes, p), hay = (t: string) => xs.some((x) => x.t === t)
    const id: Sonido | null = p.fase === 'fin' && antes.fase !== 'fin' ? 'final' : hay('caer') ? 'baja' : hay('disparo') ? 'disparar' : hay('golpe') ? 'combatir' : hay('dano') ? 'dano' : hay('mover') ? 'mover' : p.fase !== antes.fase ? 'fase' : hay('activar') ? 'orden' : null
    if (id) sonar(id)
  }
  persistir()
}
/** Lo que decide la IA no lo puede jugar la persona, y al revés. */
let vetoIA: (p: Partida, s: Suceso) => string | null = () => null
export const ponerVetoIA = (f: typeof vetoIA) => { vetoIA = f }

/** Un paso atrás. Contra la IA retrocede hasta la última decisión de la persona. */
export function deshacer() {
  const { partida, pasado } = estado
  if (!partida || !pasado.length) return false
  let i = pasado.length - 1
  while (i > 0 && pasado[i].ia) i--
  if (pasado[i].ia) return false
  // La revisión sigue creciendo para que el rival no confunda un paso atrás con un estado viejo.
  poner({ partida: { ...pasado[i].p, rev: partida.rev + 1 }, pasado: pasado.slice(0, i), futuro: [...estado.futuro.slice(-PASOS), { partida, pasado }] })
  activo(partida)?.deshecho()
  const que = [...partida.registro].slice(pasado[i].p.registro.length)[0]
  if (que) avisar(`Deshecho: ${que.texto.length > 90 ? `${que.texto.slice(0, 88)}…` : que.texto}`)
  sonar('deshacer')
  persistir()
  return true
}
export function rehacer() {
  const f = estado.futuro[estado.futuro.length - 1], rev = estado.partida?.rev ?? 0
  if (!f) return false
  poner({ partida: { ...f.partida, rev: Math.max(rev, f.partida.rev) + 1 }, pasado: f.pasado, futuro: estado.futuro.slice(0, -1) })
  activo(f.partida)?.deshecho()
  if (estado.aviso?.startsWith('Deshecho')) avisar(null)
  sonar('orden')
  persistir()
  return true
}
/** Hay algo que la persona pueda deshacer (no solo jugadas de la IA). */
export const puedeDeshacer = (e: { pasado: Paso[] }) => e.pasado.some((x) => !x.ia)
let aparcada: Partida | null = null
export const aparcadaActual = () => aparcada
export function empezar(p: Partida) {
  let aviso: string | null = null
  // La instrucción no pisa una batalla real en curso.
  if (p.instruccion) { if (estado.partida && !estado.partida.instruccion) aparcada = estado.partida }
  else {
    // La que estuviera a medias no se pierde: queda archivada para retomarla.
    const a = estado.partida?.instruccion ? aparcada : estado.partida
    if (a && a.id !== p.id && !['fin', 'despliegue'].includes(a.fase) && !archivar(a, true)) aviso = `No quedaba sitio para archivar «${a.nombre}».`
    aparcada = null
  }
  poner({ partida: p, pasado: [], futuro: [], aviso })
  if (!p.instruccion) guardarLocal(ACTUAL, p)
}
export function terminarInstruccion() { if (estado.partida?.instruccion) { poner({ partida: aparcada, pasado: [], futuro: [] }); aparcada = null } }
export function abandonar() { clearTimeout(pendiente); poner({ partida: null, pasado: [], futuro: [] }); try { localStorage.removeItem(ACTUAL) } catch { /* nada que borrar */ } }

/* ── partidas archivadas ── */
let alArchivar: (p: Partida) => void = () => {}
export const ponerAlArchivar = (f: typeof alArchivar) => { alArchivar = f }
export interface Archivada { id: string; nombre: string; fecha: string; punto: number; partida: Partida }
const crudas = () => leerLocal<Archivada[]>(ARCHIVO, [])
let leidas: { de: string | null; xs: Archivada[] } = { de: null, xs: [] }
export const archivadas = (): Archivada[] => {
  let t: string | null = null
  try { t = localStorage.getItem(ARCHIVO) } catch { /* sin permiso */ }
  if (t !== leidas.de) leidas = { de: t, xs: crudas().flatMap((a) => { const p = sanear(a.partida); return p ? [{ ...a, partida: p }] : [] }) }
  return leidas.xs
}
/** Copias de otra versión: no se pueden abrir, pero tampoco se pierden al guardar otras. */
const ilegibles = () => { const si = new Set(archivadas().map((a) => a.id)); return crudas().filter((a) => !si.has(a.id)) }
export const copiasIlegibles = () => ilegibles().length
export function archivar(p: Partida, callado = false) {
  const ok = guardarLocal(ARCHIVO, [{ id: p.id, nombre: p.nombre, fecha: new Date().toISOString(), punto: p.punto, partida: p }, ...archivadas().filter((a) => a.id !== p.id).slice(0, 11), ...ilegibles()])
  if (!callado) sonar(ok ? 'guardar' : 'error')
  alArchivar(p)
  return ok
}
export const borrarArchivada = (id: string) => guardarLocal(ARCHIVO, crudas().filter((a) => a.id !== id))

export const descargar = (nombre: string, datos: unknown) => guardarArchivo(nombre, 'json', 'application/json', JSON.stringify(datos, null, 1))
export function guardarArchivo(nombre: string, extension: string, tipo: string, contenido: string) {
  const u = URL.createObjectURL(new Blob([contenido], { type: `${tipo};charset=utf-8` })), a = document.createElement('a')
  a.href = u
  a.download = `${nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').toLowerCase()}.${extension}`
  a.click()
  setTimeout(() => URL.revokeObjectURL(u), 2000)
}
