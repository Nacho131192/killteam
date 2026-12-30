import { useSyncExternalStore } from 'react'
import { aplicar, VERSION, type Lista, type Partida, type Suceso } from '../motor/partida'
import { sonar, type Sonido } from '../audio/sonido'
import { guardarLocal, leerLocal } from './ajustes'

const ACTUAL = 'hyc.partida', ARCHIVO = 'hyc.archivo', LISTAS = 'hyc.listas', PASOS = 60

interface Estado { partida: Partida | null; pasado: Partida[]; aviso: string | null }
let estado: Estado = { partida: null, pasado: [], aviso: null }
const oyentes = new Set<() => void>()
const poner = (e: Partial<Estado>) => { estado = { ...estado, ...e }; oyentes.forEach((f) => f()) }

export function esPartida(x: unknown): x is Partida {
  const p = x as Partida
  return !!p && p.version === VERSION && Array.isArray(p.unidades) && Array.isArray(p.bandos) && p.bandos.length === 2 && Array.isArray(p.equipos) && p.equipos.length === 2 && Array.isArray(p.registro) && typeof p.punto === 'number'
}
const guardada = leerLocal<unknown>(ACTUAL, null)
if (esPartida(guardada)) estado.partida = guardada

export const usePartida = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => estado)
export const partidaActual = () => estado.partida
export const avisar = (aviso: string | null) => poner({ aviso })

let pendiente = 0
function persistir() {
  clearTimeout(pendiente)
  pendiente = window.setTimeout(() => { if (estado.partida && !estado.partida.instruccion && !guardarLocal(ACTUAL, estado.partida)) avisar('El navegador no deja guardar. Exporta la partida para no perderla.') }, 250)
}
window.addEventListener('pagehide', () => { if (estado.partida && !estado.partida.instruccion) guardarLocal(ACTUAL, estado.partida) })

const SONIDOS: Partial<Record<Suceso['t'], Sonido>> = {
  colocar: 'seleccionar', autodesplegar: 'mover', terminarDespliegue: 'fase', iniciativa: 'fase', gambito: 'mando', ardid: 'mando', activar: 'orden', reaccionar: 'orden', mover: 'mover',
  curar: 'curar', orden: 'orden', pm: 'mando', primaria: 'mando', puntuar: 'victoria', cerrarPunto: 'fase', ficha: 'pulsar', efecto: 'pulsar', objetivo: 'pulsar', accion: 'pulsar', pasar: 'pulsar',
}
/** Único camino para cambiar la partida: guarda el paso anterior, suena y persiste. */
export function hacer(s: Suceso, o: { agrupar?: boolean; mudo?: boolean } = {}) {
  const antes = estado.partida
  if (!antes) return
  const p = aplicar(antes, s)
  poner({ partida: p, pasado: o.agrupar ? estado.pasado : [...estado.pasado.slice(-PASOS + 1), antes] })
  if (!o.mudo) {
    const caen = p.unidades.some((u, i) => u.caida && !antes.unidades[i]?.caida)
    const fin = p.fase === 'fin' && antes.fase !== 'fin'
    const cambia = p.fase !== antes.fase
    const id: Sonido | undefined = fin ? 'final' : caen ? 'baja' : s.t === 'dano' ? 'dano' : cambia ? 'fase' : s.t === 'accion' && s.id === 'combatir' ? undefined : SONIDOS[s.t]
    if (id) sonar(id)
  }
  persistir()
}
export function deshacer() {
  const p = estado.pasado[estado.pasado.length - 1]
  if (!p) return
  poner({ partida: p, pasado: estado.pasado.slice(0, -1) })
  sonar('deshacer')
  persistir()
}
let aparcada: Partida | null = null
export function empezar(p: Partida) {
  // La instrucción no pisa una batalla real en curso.
  if (p.instruccion) { if (estado.partida && !estado.partida.instruccion) aparcada = estado.partida }
  else aparcada = null
  poner({ partida: p, pasado: [], aviso: null })
  if (!p.instruccion) guardarLocal(ACTUAL, p)
}
export function terminarInstruccion() { if (estado.partida?.instruccion) { poner({ partida: aparcada, pasado: [] }); aparcada = null } }
export function abandonar() { poner({ partida: null, pasado: [] }); try { localStorage.removeItem(ACTUAL) } catch { /* nada que borrar */ } }

/* ── partidas archivadas ── */
export interface Archivada { id: string; nombre: string; fecha: string; punto: number; partida: Partida }
export const archivadas = () => leerLocal<Archivada[]>(ARCHIVO, []).filter((a) => esPartida(a.partida))
export function archivar(p: Partida) {
  const ok = guardarLocal(ARCHIVO, [{ id: p.id, nombre: p.nombre, fecha: new Date().toISOString(), punto: p.punto, partida: p }, ...archivadas().filter((a) => a.id !== p.id)].slice(0, 12))
  if (ok) sonar('guardar'); else sonar('error')
  return ok
}
export const borrarArchivada = (id: string) => guardarLocal(ARCHIVO, archivadas().filter((a) => a.id !== id))

/* ── listas de comando ── */
export const listasGuardadas = () => leerLocal<Lista[]>(LISTAS, [])
export const guardarLista = (l: Lista) => { const ok = guardarLocal(LISTAS, [l, ...listasGuardadas().filter((x) => x.id !== l.id)].slice(0, 40)); sonar(ok ? 'guardar' : 'error'); return ok }
export const borrarLista = (id: string) => guardarLocal(LISTAS, listasGuardadas().filter((l) => l.id !== id))

export function descargar(nombre: string, datos: unknown) {
  const u = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 1)], { type: 'application/json' })), a = document.createElement('a')
  a.href = u
  a.download = `${nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').toLowerCase()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(u), 2000)
}
