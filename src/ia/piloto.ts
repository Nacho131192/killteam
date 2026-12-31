import { useSyncExternalStore } from 'react'
import type { Lado } from '../tipos'
import { ajustes } from '../estado/ajustes'
import { hacer, partidaActual, ponerVetoIA, suscribir } from '../estado/partida'
import { rutaActual } from '../estado/ruta'
import { activar, rechazo, unidad, type Partida, type Suceso } from '../motor/partida'
import { sonar, sonarTirada } from '../audio/sonido'
import { dadosQuietos } from '../estado/tirada'
import { resolverOferta } from '../motor/usos'
import { decidir, type Decision } from './decidir'
import type { Motivo, Plan } from './planes'

/** Lo que la IA deja ver: qué agente mueve, con qué intención y hacia dónde. Nunca su operación secreta. */
export interface Lectura { pensando: boolean; lado: Lado | null; motivo: Motivo | null; plan: Plan | null; historial: { n: number; punto: number; texto: string }[]; error: boolean; pausada: boolean }
const vacia: Lectura = { pensando: false, lado: null, motivo: null, plan: null, historial: [], error: false, pausada: false }
let lectura = vacia
const oyentes = new Set<() => void>()
const poner = (c: Partial<Lectura>) => { lectura = { ...lectura, ...c }; oyentes.forEach((f) => f()) }
export const useIA = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => lectura)

/** Bando que lleva la persona cuando juega contra la IA, o null si no hay IA (o si las dos lo son). */
export const ladoHumano = (p: Partida | null): Lado | null => (!p?.ias || (p.ias[0] && p.ias[1]) ? null : p.ias[0] ? 1 : p.ias[1] ? 0 : null)
export const esDeIA = (p: Partida | null, l: Lado) => !!p?.ias?.[l]

/* ── hilo de cálculo, con vuelta al principal si no se puede crear ── */
let hilo: Worker | null = null, sinHilo = false, turno = 0
const espera = new Map<number, (d: Decision | null) => void>()
function preguntar(p: Partida, lado: Lado, plan: Plan | null): Promise<Decision | null> {
  const nivel = p.ias![lado]!, aqui = () => { try { return decidir(p, lado, nivel, plan) } catch (e) { console.error('IA:', e); poner({ error: true }); return null } }
  if (!sinHilo && !hilo) {
    try {
      hilo = new Worker(new URL('./obrero.ts', import.meta.url), { type: 'module' })
      hilo.onmessage = (e: MessageEvent<{ id: number; d?: Decision | null; error?: string }>) => { const f = espera.get(e.data.id); espera.delete(e.data.id); if (e.data.error) { console.error('IA:', e.data.error); poner({ error: true }) } f?.(e.data.d ?? null) }
      hilo.onerror = () => { sinHilo = true; hilo?.terminate(); hilo = null; const xs = [...espera.values()]; espera.clear(); xs.forEach((f) => f(null)) }
    } catch { sinHilo = true }
  }
  if (!hilo) return Promise.resolve(aqui())
  const id = ++turno
  return new Promise((ok) => { espera.set(id, ok); hilo!.postMessage({ id, p, lado, nivel, plan }) })
}

/* ── bucle: mira la mesa y juega cuando le toca ── */
let planes: [Plan | null, Plan | null] = [null, null], ocupada = false, reloj = 0, deQuien = '', fallos = 0
const RITMO = { pausada: 1.9, normal: 1, rapida: 0.35 } as const
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))
function programar(ms = 60) { clearTimeout(reloj); reloj = window.setTimeout(() => void pensar(), ms) }
async function pensar() {
  const p = partidaActual()
  if (ocupada || !p?.ias || p.fase === 'fin' || lectura.pausada) return
  // Solo juega con la mesa a la vista: ni en otra pestaña ni en otra pantalla de la app.
  if (document.hidden || rutaActual().split('/')[0] !== 'partida') return
  if (deQuien !== p.id) { deQuien = p.id; planes = [null, null]; fallos = 0; poner({ ...vacia }) }
  ocupada = true
  let jugo = false
  try {
    for (const l of [p.turno, (1 - p.turno) as Lado]) {
      if (!p.ias[l]) continue
      const visible = !p.asalto && !p.ofertas?.length && !p.tanda && p.fase === 'tiroteo' && (p.activa ? unidad(p, p.activa.unidad).lado === l : p.turno === l)
      if (visible) poner({ pensando: true, lado: l })
      const t = performance.now(), d = await preguntar(p, l, planes[l])
      if (!d) { if (visible) poner({ pensando: false }); continue }
      // Se enseña primero la intención y luego se juega, para que dé tiempo a leerla.
      const nueva = d.motivo && d.motivo.texto !== lectura.motivo?.texto
      poner({ lado: l, pensando: false, motivo: d.motivo, plan: d.plan, historial: nueva ? [...lectura.historial, { n: p.rev, punto: p.punto, texto: d.plan ? `${unidad(p, d.plan.unidad).nombre}: ${d.motivo!.texto.charAt(0).toLowerCase()}${d.motivo!.texto.slice(1)}` : d.motivo!.texto }].slice(-60) : lectura.historial })
      await dormir(Math.max(0, d.pausa * RITMO[ajustes().ritmoIA] - (performance.now() - t)))
      // No se adelanta a los dados que todavía ruedan en pantalla.
      await dadosQuietos()
      // Si la mesa ha cambiado mientras pensaba (deshacer, otra batalla), esa decisión ya no vale.
      if (partidaActual() !== p) { planes = [null, null]; jugo = true; break }
      planes[l] = d.plan
      jugo = jugar(d.sucesos)
      break
    }
  } finally { ocupada = false }
  if (jugo) { fallos = 0; programar() } else if (atascada(partidaActual())) { fallos++; if (fallos > 2) desatascar(); else { planes = [null, null]; programar(400) } }
}
function jugar(xs: Suceso[]): boolean {
  let algo = false
  for (const s of xs) {
    const p = partidaActual()!
    if (s.t === 'dano' && unidad(p, s.unidad).caida) continue
    const sonido = s.t === 'asalto' ? ('ataque' in s.cambio && s.cambio.ataque && !p.asalto!['lucha' as never] ? 'dados' : 'defensa' in s.cambio && s.cambio.defensa ? 'dados' : 'dados' in s.cambio ? 'combatir' : null) : s.t === 'asaltar' ? (s.asalto.tipo === 'disparo' ? 'disparar' : 'combatir') : null
    if (!hacer(s, { ia: true, agrupar: algo, mudo: ['usarArma', 'asalto', 'asaltar', 'nota', 'finAsalto', 'resuelta', 'prosigue', 'finTanda'].includes(s.t) || (s.t === 'accion' && ['disparar', 'combatir'].includes(s.id)) })) { if (!algo) return false; continue }
    if (sonido === 'dados') sonarTirada(); else if (sonido) sonar(sonido)
    algo = true
  }
  return algo
}
/** ¿La mesa espera de verdad a la IA? Si es así y no contesta, no se puede dejar colgada la batalla. */
const atascada = (p: Partida | null) => !!p?.ias && !p.asalto && (!!p.ofertas?.length && !!p.ias[p.ofertas[0].lado] || !!p.tanda && !!p.ias[p.tanda.lado] || (p.fase === 'tiroteo' && !!p.ias[p.activa ? unidad(p, p.activa.unidad).lado : p.turno]) || (p.fase === 'gambitos' && !!p.ias[p.turno]))
function desatascar() {
  const p = partidaActual()!
  // Lo pendiente de una regla se deja pasar: nunca puede bloquear la mesa.
  if (p.ofertas?.length || p.tanda) { fallos = 0; if (p.ofertas?.length) for (const s of resolverOferta(p, false)) hacer(s, { ia: true }); else hacer({ t: 'finTanda' }, { ia: true }); programar(); return }
  const l = (p.activa ? unidad(p, p.activa.unidad).lado : p.turno) as Lado, s: Suceso = p.fase === 'gambitos' ? { t: 'pasar', lado: l } : p.activa ? { t: 'terminarActivacion' } : { t: 'sinReaccion' }
  fallos = 0
  if (!rechazo(p, s) && p.unidades.every((u) => u.lado !== l || !u.lista || p.activa)) { hacer(s, { ia: true }); programar() }
  else { const u = p.unidades.find((x) => x.lado === l && x.lista && !x.caida); if (u && hacer(activar(p, u, 'ocultar'), { ia: true })) programar() }
}
export function pausarIA(pausada: boolean) { poner({ pausada }); if (!pausada) programar() }
/** Vuelve a calcular desde cero lo que esté pensando. */
export function reiniciarIA() { planes = [null, null]; poner({ error: false, plan: null }); programar() }

/** La persona no puede jugar por la IA, salvo para corregir la mesa a mano. */
function veto(p: Partida, s: Suceso): string | null {
  const l = ladoHumano(p)
  if (l === null) return p.ias ? 'Juegan las dos IA: solo puedes mirar' : null
  const suyo = 'lado' in s && s.lado !== undefined && s.lado !== l && ['gambito', 'ardid', 'pasar', 'primaria', 'puntuar', 'autodesplegar', 'usarObjeto', 'usar', 'ceder'].includes(s.t)
  const pendiente = (s.t === 'resuelta' && !!p.ofertas?.length && p.ofertas[0].lado !== l) || (s.t === 'finTanda' && !!p.tanda && p.tanda.lado !== l) || (s.t === 'tanda' && s.tanda.lado !== l) || (s.t === 'libre' && unidad(p, s.unidad).lado !== l)
  const agente = (s.t === 'activar' || s.t === 'reaccionar') && unidad(p, s.unidad).lado !== l
  const activa = ['accion', 'mover', 'terminarActivacion', 'asaltar'].includes(s.t) && !!p.activa && unidad(p, p.activa.unidad).lado !== l
  return suyo || pendiente || agente || activa || (s.t === 'sinReaccion' && p.turno !== l) || (s.t === 'colocar' && p.fase === 'despliegue' && unidad(p, s.unidad).lado !== l) ? 'Eso lo decide la IA' : null
}
let en = false
/** Se llama una vez al arrancar: escucha la partida y despierta a la IA cuando haga falta. */
export function iniciarIA() {
  if (en) return
  en = true
  ponerVetoIA(veto)
  let entradas = 0
  suscribir(() => {
    const p = partidaActual()
    // Al deshacer, lo que la IA tenía pensado ya no sirve.
    if (p && p.registro.length < entradas) planes = [null, null]
    entradas = p?.registro.length ?? 0
    if (p?.ias) programar(); else if (hilo && !espera.size) { hilo.terminate(); hilo = null }
  })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) programar() })
  addEventListener('hashchange', () => programar())
  programar()
}
