import { useSyncExternalStore } from 'react'
import { aplicar, rechazo, sanear, type Lista, type Partida, type Suceso } from '../motor/partida'
import { compararPartidas } from '../motor/animaciones'
import { sonar, type Sonido } from '../audio/sonido'
import { guardarLocal, leerLocal } from './ajustes'

const ACTUAL = 'hyc.partida', ARCHIVO = 'hyc.archivo', LISTAS = 'hyc.listas', PASOS = 60

interface Estado { partida: Partida | null; pasado: Partida[]; aviso: string | null }
let estado: Estado = { partida: null, pasado: [], aviso: null }
const oyentes = new Set<() => void>()
const poner = (e: Partial<Estado>) => { estado = { ...estado, ...e }; oyentes.forEach((f) => f()) }

const guardada = sanear(leerLocal<unknown>(ACTUAL, null))
if (guardada) estado.partida = guardada

/** La sesión online se engancha aquí para enviar cada jugada. */
export interface Enlace { jugada(s: Suceso): void; deshecho(): void; puede(s: Suceso, p: Partida): string | null }
let enlace: Enlace | null = null
export const enlazar = (e: Enlace | null) => { enlace = e }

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
  curar: 'curar', tirada: 'dados', marcador: 'orden', orden: 'orden', pm: 'mando', primaria: 'mando', puntuar: 'victoria', cerrarPunto: 'fase', ficha: 'pulsar', efecto: 'pulsar', objetivo: 'pulsar', accion: 'pulsar', pasar: 'pulsar',
}
/** Único camino para cambiar la partida: guarda el paso anterior, suena y persiste. */
export function hacer(s: Suceso, o: { agrupar?: boolean; mudo?: boolean } = {}) {
  const antes = estado.partida
  if (!antes) return false
  // Ningún control puede llevar la partida a un estado imposible: el motor tiene la última palabra.
  const no = rechazo(antes, s) ?? enlace?.puede(s, antes) ?? null
  if (no) { sonar('error'); avisar(`${no}.`); return false }
  const p = aplicar(antes, s)
  poner({ partida: p, pasado: o.agrupar ? estado.pasado : [...estado.pasado.slice(-PASOS + 1), antes] })
  if (!o.mudo) {
    const caen = p.unidades.some((u, i) => u.caida && !antes.unidades[i]?.caida)
    const fin = p.fase === 'fin' && antes.fase !== 'fin'
    const cambia = p.fase !== antes.fase
    const id: Sonido | undefined = fin ? 'final' : caen ? 'baja' : s.t === 'dano' ? 'dano' : cambia ? 'fase' : s.t === 'accion' && s.id === 'combatir' ? undefined : SONIDOS[s.t]
    if (id) sonar(id)
  }
  enlace?.jugada(s)
  persistir()
  return true
}
/** Estado llegado del rival o de un paquete: se muestra con sus animaciones y sonidos, y no se puede deshacer desde aquí. */
export function recibir(p: Partida) {
  const antes = estado.partida
  poner({ partida: p, pasado: [] })
  if (antes && antes.id === p.id) {
    const xs = compararPartidas(antes, p), hay = (t: string) => xs.some((x) => x.t === t)
    const id: Sonido | null = p.fase === 'fin' && antes.fase !== 'fin' ? 'final' : hay('caer') ? 'baja' : hay('disparo') ? 'disparar' : hay('golpe') ? 'combatir' : hay('dano') ? 'dano' : hay('mover') ? 'mover' : p.fase !== antes.fase ? 'fase' : hay('activar') ? 'orden' : null
    if (id) sonar(id)
  }
  persistir()
}
export function deshacer() {
  const p = estado.pasado[estado.pasado.length - 1]
  if (!p) return
  // La revisión sigue creciendo para que el rival no confunda un paso atrás con un estado viejo.
  poner({ partida: { ...p, rev: (estado.partida?.rev ?? p.rev) + 1 }, pasado: estado.pasado.slice(0, -1) })
  enlace?.deshecho()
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
export const archivadas = () => leerLocal<Archivada[]>(ARCHIVO, []).flatMap((a) => { const p = sanear(a.partida); return p ? [{ ...a, partida: p }] : [] })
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
