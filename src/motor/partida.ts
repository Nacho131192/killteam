import type { Agente, Arma, Equipo, Lado, Orden } from '../tipos'
import reglas from '../data/reglas.json'
import universal from '../data/equipo-universal.json'
import misiones from '../data/misiones.json'
import { normal } from './reglasArma'
import { distancia, enTablero, radioPeana, separacion, type ClaseTerreno, type Disco, type Pieza, type Punto } from './geometria'

export const VERSION = 1
export type Fase = 'despliegue' | 'iniciativa' | 'gambitos' | 'tiroteo' | 'puntuacion' | 'fin'
export type Operacion = 'critica' | 'tactica' | 'bajas'

export interface EfectoVivo { id: string; nombre: string; lpa?: number; caduca: 'activacion' | 'punto' | 'partida' }
export interface Unidad {
  id: string
  lado: Lado
  agente: string
  nombre: string
  opcion: string | null
  heridas: number
  orden: Orden
  lista: boolean
  caida: boolean
  reaccionado: boolean
  pos: Punto | null
  fichas: Record<string, number>
  efectos: EfectoVivo[]
  usos: Record<string, number>
}
export interface Bando {
  nombre: string
  equipo: string[]
  pm: number
  usosEquipo: Record<string, number>
  gambitos: string[]
  ardides: string[]
  tactica: string
  primaria: Operacion | null
  pv: { critica: number[]; tactica: number[] }
  inicial: number
}
export interface Objetivo extends Punto { id: string; portador: string | null; marca: Lado | null; control: Lado | null; }
export interface Marcador extends Punto { id: string; tipo: string; lado: Lado }
export interface Activa { unidad: string; pa: number; hechas: string[]; movido: number; reaccion: boolean }
export interface Entrada { n: number; punto: number; lado: Lado | null; tipo: string; texto: string }

export interface Partida {
  version: number
  id: string
  creada: string
  nombre: string
  /** tablero = posiciones y línea de visión en pantalla; mesa = todo se mide sobre la mesa física */
  modo: 'tablero' | 'mesa'
  instruccion?: boolean
  mapa: string
  suelo: string
  critica: string
  cerrado: boolean
  equipos: [Equipo, Equipo]
  bandos: [Bando, Bando]
  unidades: Unidad[]
  terreno: Pieza[]
  objetivos: Objetivo[]
  marcadores: Marcador[]
  punto: number
  fase: Fase
  iniciativa: Lado | null
  turno: Lado
  pases: number
  activa: Activa | null
  registro: Entrada[]
}

export interface SeleccionAgente { agente: string; opcion: string | null; nombre?: string }
export interface Lista { id: string; nombre: string; equipo: string; agentes: SeleccionAgente[]; objetos: string[] }
export interface Alta {
  nombre: string
  modo: Partida['modo']
  mapa: string
  critica: string
  cerrado?: boolean
  instruccion?: boolean
  bandos: [AltaBando, AltaBando]
}
export interface AltaBando { nombre: string; equipo: Equipo; agentes: SeleccionAgente[]; objetos: string[]; tactica: string }

export const clases = misiones.terrenos as Record<string, ClaseTerreno>
export const otro = (l: Lado) => (1 - l) as Lado
let contador = 0
export const nuevoId = (p = 'x') => `${p}-${Date.now().toString(36)}-${(contador++).toString(36)}`

/* ───────── consultas ───────── */
export const unidad = (p: Partida, id: string) => p.unidades.find((u) => u.id === id)!
export const agenteDe = (p: Partida, u: Unidad): Agente => p.equipos[u.lado].agentes.find((a) => a.id === u.agente)!
export const vivas = (p: Partida, l: Lado) => p.unidades.filter((u) => u.lado === l && !u.caida)
export const listas = (p: Partida, l: Lado) => vivas(p, l).filter((u) => u.lista)
export const lesionado = (p: Partida, u: Unidad) => u.heridas < agenteDe(p, u).heridas / 2
/** Lesión que penaliza: las Campanas de la plaga la anulan. */
export const penaliza = (p: Partida, u: Unidad) => lesionado(p, u) && !p.bandos[u.lado].equipo.includes('campanas')
export function lpaDe(p: Partida, u: Unidad) {
  const suma = u.efectos.reduce((s, e) => s + (e.lpa ?? 0), 0)
  return Math.max(0, agenteDe(p, u).lpa + Math.max(-1, Math.min(1, suma)))
}
export const movDe = (p: Partida, u: Unidad) => Math.max(2, agenteDe(p, u).mov - (penaliza(p, u) ? 2 : 0))
export const disco = (p: Partida, u: Unidad): Disco | null => (u.pos ? { ...u.pos, r: radioPeana(agenteDe(p, u).peana) } : null)
export const tieneRegla = (p: Partida, l: Lado, patron: RegExp) => p.equipos[l].reglas.some((r) => patron.test(normal(r.nombre)))

/** null = en mesa física la app no lo sabe. */
export function enemigosEncima(p: Partida, u: Unidad): Unidad[] | null {
  const d = disco(p, u)
  if (p.modo === 'mesa' || !d) return null
  return vivas(p, otro(u.lado)).filter((e) => { const o = disco(p, e); return o && separacion(d, o) <= 1 })
}

export function armasDe(p: Partida, u: Unidad): Arma[] {
  const a = agenteDe(p, u), b = p.bandos[u.lado]
  const op = a.opciones?.find((o) => o.id === u.opcion)
  const propias = op ? a.armas.filter((x) => op.armas.includes(x.id)) : a.armas
  const objetos = objetosDisponibles(p.equipos[u.lado]).filter((o) => b.equipo.includes(o.id) && o.armas)
  const extra = objetos.flatMap((o) => (o.usos && (b.usosEquipo[o.id] ?? 0) >= o.usos ? [] : o.armas!))
  return [...propias, ...extra]
}

export type Objeto = Equipo['equipo'][number] & { marcador?: string; terreno?: string }
export const objetosDisponibles = (e: Equipo): Objeto[] => [...e.equipo, ...(universal.objetos as unknown as Objeto[])]
export const maximoObjetos = universal.maximo

export function controlDe(p: Partida, o: Objetivo): Lado | null {
  if (o.control !== null || p.modo === 'mesa') return o.control
  if (o.portador) return unidad(p, o.portador)?.lado ?? null
  const suma = [0, 0]
  for (const u of p.unidades) {
    const d = !u.caida && disco(p, u)
    if (d && distancia(d, o) - d.r - 0.79 <= 1) suma[u.lado] += lpaDe(p, u) + (agenteDe(p, u).habilidades.some((h) => /portador del icono|icon bearer/.test(normal(h.nombre))) ? 1 : 0)
  }
  return suma[0] === suma[1] ? null : suma[0] > suma[1] ? 0 : 1
}

/** Grado de bajas 0-5: bajas necesarias = redondeo de (tamaño inicial × grado / 5). */
export const umbralesBajas = (inicial: number) => [1, 2, 3, 4, 5].map((g) => Math.max(1, Math.round((inicial * g) / 5)))
export function gradoBajas(p: Partida, l: Lado) {
  const rival = otro(l)
  const bajas = p.unidades.filter((u) => u.lado === rival && u.caida).length
  return umbralesBajas(p.bandos[rival].inicial).filter((n) => bajas >= n).length
}
const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export function marcador(p: Partida, l: Lado, final = p.fase === 'fin') {
  const b = p.bandos[l]
  const critica = Math.min(6, suma(b.pv.critica)), tactica = Math.min(6, suma(b.pv.tactica))
  const g = gradoBajas(p, l)
  const bajas = g + (final && g > gradoBajas(p, otro(l)) ? 1 : 0)
  const base = { critica, tactica, bajas }
  const primaria = final && b.primaria ? Math.ceil(base[b.primaria] / 2) : 0
  return { ...base, primaria, total: critica + tactica + bajas + primaria }
}

/** PV de operación crítica que propone la app al cerrar el punto. */
export function propuestaCritica(p: Partida, l: Lado): number {
  if (p.punto < 2) return 0
  const auto = misiones.criticas.find((c) => c.id === p.critica)?.auto
  const mios = p.objetivos.filter((o) => controlDe(p, o) === l).length
  const suyos = p.objetivos.filter((o) => controlDe(p, o) === otro(l)).length
  if (auto === 'control') return (mios > 0 ? 1 : 0) + (mios > suyos ? 1 : 0)
  if (auto === 'marcados') return Math.min(2, p.objetivos.filter((o) => o.marca === l).length)
  if (auto === 'esclusas') {
    const [centro, ...lados] = p.objetivos
    const lejano = [...lados].sort((a, b) => (l === 0 ? b.x - a.x : a.x - b.x))[0]
    return (centro && controlDe(p, centro) === l ? 1 : 0) + (lejano && controlDe(p, lejano) === l ? 1 : 0)
  }
  return 0
}

/* ───────── acciones de la activación ───────── */
export interface AccionBasica { id: string; nombre: string; pa: number; mueve?: boolean; texto: string; impide: string }
export const basicas = reglas.acciones as AccionBasica[]
export interface Permiso { ok: boolean; motivo?: string }
const no = (motivo: string): Permiso => ({ ok: false, motivo })

export function puede(p: Partida, id: string, pa = basicas.find((b) => b.id === id)?.pa ?? 1, como?: string): Permiso {
  const a = p.activa
  if (!a) return no('Activa primero a un agente')
  const u = unidad(p, a.unidad), tipo = como ?? id
  const encima = enemigosEncima(p, u), hay = (x: string) => a.hechas.includes(x)
  const limite = a.reaccion ? 1 : lpaDe(p, u)
  if (a.pa + pa > limite) return no(a.reaccion ? 'Al reaccionar solo hay una acción de 1 PA' : `No le quedan PA (${limite - a.pa} de ${limite})`)
  if (a.reaccion && id === 'guardia') return no('No puede ponerse en guardia al reaccionar')
  const veces = a.hechas.filter((x) => x === tipo).length
  if (veces) {
    const doble = tipo === 'disparar' || tipo === 'combatir'
    const astartes = doble && tieneRegla(p, u.lado, /^astartes/) && veces < 2 && !(hay('disparar') && a.hechas.filter((x) => x === (tipo === 'disparar' ? 'combatir' : 'disparar')).length > 1)
    const rapido = tipo === 'disparar' && tieneRegla(p, u.lado, /^fuego rapido/) && veces < 2 && a.movido === 0
    if (!astartes && !rapido) return no('Ya ha hecho esta acción en esta activación')
  }
  const oculto = u.orden === 'ocultar', trabado = !!encima?.length, libre = encima !== null && !trabado
  switch (tipo) {
    case 'reposicionarse':
      if (trabado) return no('Tiene un enemigo encima')
      if (hay('cargar') || hay('retroceder')) return no('No tras Cargar o Retroceder')
      break
    case 'correr':
      if (trabado) return no('Tiene un enemigo encima')
      if (hay('cargar')) return no('No tras Cargar')
      break
    case 'retroceder':
      if (libre) return no('No tiene enemigos encima')
      if (hay('reposicionarse') || hay('cargar')) return no('No tras Reposicionarse o Cargar')
      break
    case 'cargar':
      if (oculto) return no('Oculto: no puede Cargar')
      if (trabado) return no('Ya tiene un enemigo encima')
      if (hay('reposicionarse') || hay('correr') || hay('retroceder')) return no('No tras otro movimiento')
      break
    case 'disparar':
      if (oculto && !armasDe(p, u).some((w) => w.tipo === 'distancia' && w.reglas.some((r) => /^silenciosa/.test(normal(r))))) return no('Oculto: solo con un arma Silenciosa')
      if (trabado) return no('Tiene un enemigo encima')
      break
    case 'combatir':
      if (id === 'combatir' && libre) return no('No tiene enemigos encima')
      if (id !== 'combatir' && oculto) return no('Exige orden de Trabarse')
      break
    case 'recoger':
      if (trabado) return no('Tiene un enemigo encima')
      if (p.objetivos.some((o) => o.portador === u.id)) return no('Ya lleva un marcador')
      break
    case 'colocar':
      if (p.modo === 'tablero' && !p.objetivos.some((o) => o.portador === u.id)) return no('No lleva ningún marcador')
      if (hay('recoger')) return no('Lo recogió en esta activación')
      break
    case 'mision':
      if (trabado) return no('Tiene un enemigo encima')
      break
    case 'guardia':
      if (!p.cerrado) return no('Solo en zonas de combate cerrado')
      if (oculto) return no('Exige orden de Trabarse')
      if (trabado) return no('Tiene un enemigo encima')
      break
  }
  return { ok: true }
}

/** Pulgadas disponibles para una acción de movimiento. */
export function alcanceMovimiento(p: Partida, id: string): number {
  const a = p.activa!, u = unidad(p, a.unidad), mov = movDe(p, u)
  const extra = id === 'reposicionarse' && p.bandos[u.lado].gambitos.includes('golpead-deprisa') ? 1 : 0
  const max = id === 'correr' ? 3 : id === 'cargar' ? mov + 2 : mov + extra
  return a.reaccion ? Math.min(2, max) : max
}

export function validarDestino(p: Partida, id: string, u: Unidad, destino: Punto, coste: number): Permiso {
  const d: Disco = { ...destino, r: radioPeana(agenteDe(p, u).peana) }
  if (!enTablero(d)) return no('Se sale del tablero')
  if (coste > alcanceMovimiento(p, id)) return no(`Recorre ${coste}" y su máximo es ${alcanceMovimiento(p, id)}"`)
  for (const o of p.unidades) {
    const e = !o.caida && o.id !== u.id && disco(p, o)
    if (e && distancia(d, e) < d.r + e.r - 0.02) return no(`Choca con ${o.nombre}`)
  }
  const encima = vivas(p, otro(u.lado)).some((e) => { const x = disco(p, e); return x && separacion(d, x) <= 1 })
  if (id === 'cargar' && !encima) return no('Debe acabar a 1" o menos de un enemigo')
  if (id !== 'cargar' && encima) return no('No puede acabar en zona de control enemiga')
  return { ok: true }
}

/* ───────── sucesos ───────── */
export type Suceso =
  | { t: 'colocar'; unidad: string; pos: Punto | null }
  | { t: 'autodesplegar'; lado: Lado }
  | { t: 'terminarDespliegue' }
  | { t: 'iniciativa'; ganador: Lado; tiradas?: [number, number] }
  | { t: 'gambito'; lado: Lado; ids: string[] }
  | { t: 'ardid'; lado: Lado; id: string; pm: number }
  | { t: 'pasar'; lado: Lado }
  | { t: 'activar'; unidad: string; orden: Orden }
  | { t: 'reaccionar'; unidad: string }
  | { t: 'sinReaccion' }
  | { t: 'accion'; id: string; nombre: string; pa: number; como?: string }
  | { t: 'mover'; id: string; nombre: string; pa: number; destino: Punto; coste: number }
  | { t: 'terminarActivacion' }
  | { t: 'dano'; unidad: string; dano: number; fuente: string }
  | { t: 'curar'; unidad: string; heridas: number; fuente: string }
  | { t: 'ficha'; unidad: string; ficha: string; cambio: number }
  | { t: 'efecto'; unidad: string; efecto: EfectoVivo }
  | { t: 'quitarEfecto'; unidad: string; id: string }
  | { t: 'orden'; unidad: string; orden: Orden }
  | { t: 'usarArma'; unidad: string; arma: string }
  | { t: 'pm'; lado: Lado; cambio: number; motivo: string }
  | { t: 'primaria'; lado: Lado; op: Operacion }
  | { t: 'objetivo'; id: string; cambio: Partial<Objetivo>; texto?: string }
  | { t: 'marcador'; tipo: string; lado: Lado; pos: Punto }
  | { t: 'quitarMarcador'; id: string }
  | { t: 'pieza'; pieza: Pieza }
  | { t: 'quitarPieza'; id: string }
  | { t: 'puntuar'; lado: Lado; op: 'critica' | 'tactica'; punto: number; pv: number }
  | { t: 'cerrarPunto' }
  | { t: 'nota'; texto: string; lado?: Lado; tipo?: string }

export function crearPartida(a: Alta): Partida {
  const mapa = misiones.mapas.find((m) => m.id === a.mapa) ?? misiones.mapas[0]
  const unidades: Unidad[] = a.bandos.flatMap((b, l) => {
    const cuenta: Record<string, number> = {}
    const total: Record<string, number> = {}
    b.agentes.forEach((s) => { total[s.agente] = (total[s.agente] ?? 0) + 1 })
    return b.agentes.map((s, i) => {
      const ag = b.equipo.agentes.find((x) => x.id === s.agente)!
      cuenta[s.agente] = (cuenta[s.agente] ?? 0) + 1
      return {
        id: `${l}-${i}`, lado: l as Lado, agente: s.agente,
        nombre: s.nombre?.trim() || (total[s.agente] > 1 ? `${ag.nombre} ${cuenta[s.agente]}` : ag.nombre),
        opcion: s.opcion ?? ag.opciones?.[0]?.id ?? null, heridas: ag.heridas, orden: 'ocultar' as Orden, lista: true, caida: false, reaccionado: false,
        pos: null, fichas: {}, efectos: [], usos: {},
      }
    })
  })
  const p: Partida = {
    version: VERSION, id: nuevoId('partida'), creada: new Date().toISOString(), nombre: a.nombre, modo: a.modo, instruccion: a.instruccion,
    mapa: mapa.id, suelo: mapa.suelo, critica: a.critica, cerrado: !!a.cerrado,
    equipos: [a.bandos[0].equipo, a.bandos[1].equipo],
    bandos: a.bandos.map((b) => ({
      nombre: b.nombre, equipo: b.objetos, pm: 2, usosEquipo: {}, gambitos: [], ardides: [], tactica: b.tactica, primaria: null,
      pv: { critica: [0, 0, 0, 0], tactica: [0, 0, 0, 0] }, inicial: b.agentes.length,
    })) as unknown as [Bando, Bando],
    unidades, terreno: mapa.terreno.map((z, i) => ({ ...z, id: `z${i}` })),
    objetivos: mapa.objetivos.map(([x, y], i) => ({ id: `o${i}`, x, y, portador: null, marca: null, control: null })),
    marcadores: [], punto: 1, fase: a.modo === 'mesa' ? 'iniciativa' : 'despliegue', iniciativa: null, turno: 0, pases: 0, activa: null, registro: [],
  }
  anotar(p, null, 'fase', `Comienza la batalla: ${a.bandos[0].nombre} contra ${a.bandos[1].nombre}`)
  return p
}

function anotar(p: Partida, lado: Lado | null, tipo: string, texto: string) {
  p.registro.push({ n: p.registro.length + 1, punto: p.punto, lado, tipo, texto })
}

/** Rejilla de despliegue ordenada dentro de la zona de descenso. */
function sitiosDespliegue(p: Partida, l: Lado): Map<string, Punto> {
  const mapa = new Map<string, Punto>(), us = vivas(p, l)
  const filas = Math.ceil(us.length / 2)
  us.forEach((u, i) => {
    const r = radioPeana(agenteDe(p, u).peana), col = i % 2, fila = Math.floor(i / 2)
    const y = 11 + (fila - (filas - 1) / 2) * Math.min(3.4, 19 / Math.max(1, filas)) + (col ? 0.7 : 0)
    const x = col ? 2.95 - r : 0.1 + r
    mapa.set(u.id, { x: l === 0 ? x : 30 - x, y: Math.max(r + 0.05, Math.min(22 - r - 0.05, y)) })
  })
  return mapa
}

function herir(p: Partida, u: Unidad, dano: number, fuente: string) {
  if (u.caida || dano <= 0) return
  const antes = u.heridas, habia = lesionado(p, u)
  u.heridas = Math.max(0, antes - dano)
  if (u.heridas === 0) {
    u.caida = true
    u.lista = false
    for (const o of p.objetivos) if (o.portador === u.id) { o.portador = null; if (u.pos) { o.x = u.pos.x; o.y = u.pos.y } }
    anotar(p, u.lado, 'baja', `${u.nombre} cae (${fuente}, ${dano} de daño)`)
  } else {
    anotar(p, u.lado, 'dano', `${u.nombre} sufre ${dano} (${fuente}) y queda con ${u.heridas}`)
    if (!habia && lesionado(p, u)) anotar(p, u.lado, 'dano', `${u.nombre} está lesionado: −2" y sus armas impactan 1 peor`)
  }
}

/** Decide de quién es el turno después de una activación. */
function avanzarTurno(p: Partida, desde: Lado) {
  const rival = otro(desde)
  if (!listas(p, 0).length && !listas(p, 1).length) return abrirPuntuacion(p)
  if (listas(p, rival).length || puedenReaccionar(p, rival).length) p.turno = rival
  else p.turno = desde
}
export function puedenReaccionar(p: Partida, l: Lado): Unidad[] {
  if (listas(p, l).length || !listas(p, otro(l)).length) return []
  const cualquiera = tieneRegla(p, l, /^astartes/)
  return vivas(p, l).filter((u) => !u.lista && !u.reaccionado && (cualquiera || u.orden === 'trabar'))
}
function abrirPuntuacion(p: Partida) {
  p.fase = 'puntuacion'
  p.activa = null
  if (p.punto >= 2) for (const l of [0, 1] as Lado[]) p.bandos[l].pv.critica[p.punto - 1] = propuestaCritica(p, l)
  anotar(p, null, 'fase', `Termina el tiroteo del punto de inflexión ${p.punto}`)
}
function cerrarActivacion(p: Partida) {
  const a = p.activa
  if (!a) return
  const u = unidad(p, a.unidad)
  u.lista = false
  if (a.reaccion) u.reaccionado = true
  else u.efectos = u.efectos.filter((e) => e.caduca !== 'activacion')
  p.activa = null
  avanzarTurno(p, u.lado)
}

/** Aplica un suceso y devuelve una partida nueva. Nunca modifica la original. */
export function aplicar(previa: Partida, s: Suceso): Partida {
  const p: Partida = { ...structuredClone({ ...previa, equipos: null as unknown as Partida['equipos'] }), equipos: previa.equipos }
  switch (s.t) {
    case 'colocar': unidad(p, s.unidad).pos = s.pos; break
    case 'autodesplegar': sitiosDespliegue(p, s.lado).forEach((pos, id) => { const u = unidad(p, id); u.pos ??= pos }); break
    case 'terminarDespliegue':
      p.fase = 'iniciativa'
      anotar(p, null, 'fase', 'Despliegue completado. Todos los agentes empiezan ocultos')
      break
    case 'iniciativa': {
      p.iniciativa = s.ganador
      p.turno = s.ganador
      p.pases = 0
      if (s.tiradas) anotar(p, null, 'dados', `Iniciativa: ${s.tiradas[0]} contra ${s.tiradas[1]}`)
      for (const l of [0, 1] as Lado[]) {
        const gana = p.punto === 1 || l === s.ganador ? 1 : 2
        p.bandos[l].pm += gana
        p.bandos[l].gambitos = []
        p.bandos[l].ardides = []
      }
      for (const u of p.unidades) if (!u.caida) { u.lista = true; u.reaccionado = false; u.efectos = u.efectos.filter((e) => e.caduca !== 'punto') }
      p.marcadores = p.marcadores.filter((m) => !['moscas', 'barrer'].includes(m.tipo))
      p.fase = 'gambitos'
      anotar(p, s.ganador, 'fase', `${p.bandos[s.ganador].nombre} tiene la iniciativa en el punto ${p.punto}`)
      break
    }
    case 'gambito': {
      const b = p.bandos[s.lado], g = p.equipos[s.lado].gambitos
      b.gambitos = s.ids
      anotar(p, s.lado, 'mando', `${b.nombre} elige ${g?.nombre ?? 'gambito'}: ${s.ids.map((i) => g?.opciones.find((o) => o.id === i)?.nombre ?? i).join(' y ')}`)
      if (p.fase === 'gambitos') { p.pases = 0; p.turno = otro(s.lado) }
      break
    }
    case 'ardid': {
      const b = p.bandos[s.lado], a = p.equipos[s.lado].ardides.find((x) => x.id === s.id)
      b.pm = Math.max(0, b.pm - s.pm)
      if (s.id !== 'repeticion') b.ardides.push(s.id)
      anotar(p, s.lado, 'mando', `${b.nombre} usa ${a?.nombre ?? 'Repetición de mando'} (${s.pm} PM)`)
      if (p.fase === 'gambitos') { p.pases = 0; p.turno = otro(s.lado) }
      break
    }
    case 'pasar':
      p.pases++
      anotar(p, s.lado, 'mando', `${p.bandos[s.lado].nombre} pasa`)
      if (p.pases >= 2) { p.fase = 'tiroteo'; p.pases = 0; p.turno = p.iniciativa ?? 0; anotar(p, null, 'fase', `Comienza el tiroteo del punto ${p.punto}`) }
      else p.turno = otro(s.lado)
      break
    case 'activar': {
      const u = unidad(p, s.unidad)
      if (u.orden !== s.orden) u.orden = s.orden
      p.activa = { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: false }
      p.turno = u.lado
      anotar(p, u.lado, 'activar', `${u.nombre} se activa: ${s.orden === 'trabar' ? 'Trabarse' : 'Ocultarse'}`)
      if (u.fichas.veneno) herir(p, u, 1, 'veneno')
      if (u.caida) cerrarActivacion(p)
      break
    }
    case 'reaccionar': {
      const u = unidad(p, s.unidad)
      p.activa = { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: true }
      anotar(p, u.lado, 'activar', `${u.nombre} reacciona`)
      break
    }
    case 'sinReaccion':
      anotar(p, p.turno, 'activar', `${p.bandos[p.turno].nombre} no reacciona`)
      p.turno = otro(p.turno)
      break
    case 'accion': {
      const a = p.activa!
      a.pa += s.pa
      a.hechas.push(s.como ?? s.id)
      anotar(p, unidad(p, a.unidad).lado, 'accion', `${unidad(p, a.unidad).nombre}: ${s.nombre} (${s.pa} PA)`)
      break
    }
    case 'mover': {
      const a = p.activa!, u = unidad(p, a.unidad)
      a.pa += s.pa
      a.hechas.push(s.id)
      a.movido += s.coste
      u.pos = s.destino
      for (const o of p.objetivos) if (o.portador === u.id) { o.x = s.destino.x; o.y = s.destino.y }
      anotar(p, u.lado, 'accion', `${u.nombre}: ${s.nombre}, ${s.coste}" (${s.pa} PA)`)
      break
    }
    case 'terminarActivacion': cerrarActivacion(p); break
    case 'dano': herir(p, unidad(p, s.unidad), s.dano, s.fuente); break
    case 'curar': {
      const u = unidad(p, s.unidad), max = agenteDe(p, u).heridas, antes = u.heridas
      u.heridas = Math.min(max, u.heridas + s.heridas)
      if (u.caida && u.heridas > 0) u.caida = false
      anotar(p, u.lado, 'curar', `${u.nombre} recupera ${u.heridas - antes} (${s.fuente})`)
      break
    }
    case 'ficha': {
      const u = unidad(p, s.unidad), n = Math.max(0, (u.fichas[s.ficha] ?? 0) + s.cambio)
      if (n) u.fichas[s.ficha] = n
      else delete u.fichas[s.ficha]
      anotar(p, u.lado, 'ficha', `${u.nombre} ${s.cambio > 0 ? 'recibe' : 'pierde'} una ficha: ${s.ficha}`)
      break
    }
    case 'efecto': {
      const u = unidad(p, s.unidad)
      u.efectos = [...u.efectos.filter((e) => e.id !== s.efecto.id), s.efecto]
      anotar(p, u.lado, 'ficha', `${u.nombre}: ${s.efecto.nombre}`)
      break
    }
    case 'quitarEfecto': { const u = unidad(p, s.unidad); u.efectos = u.efectos.filter((e) => e.id !== s.id); break }
    case 'orden': { const u = unidad(p, s.unidad); u.orden = s.orden; anotar(p, u.lado, 'activar', `${u.nombre} pasa a ${s.orden === 'trabar' ? 'Trabarse' : 'Ocultarse'}`); break }
    case 'usarArma': {
      const u = unidad(p, s.unidad), b = p.bandos[u.lado]
      u.usos[s.arma] = (u.usos[s.arma] ?? 0) + 1
      const o = objetosDisponibles(p.equipos[u.lado]).find((x) => b.equipo.includes(x.id) && x.armas?.some((w) => w.id === s.arma))
      const gratis = agenteDe(p, u).habilidades.some((h) => /^granadero/.test(normal(h.nombre)))
      if (o?.usos && !gratis) b.usosEquipo[o.id] = (b.usosEquipo[o.id] ?? 0) + 1
      break
    }
    case 'pm': p.bandos[s.lado].pm = Math.max(0, p.bandos[s.lado].pm + s.cambio); anotar(p, s.lado, 'mando', `${p.bandos[s.lado].nombre}: ${s.cambio > 0 ? '+' : '−'}${Math.abs(s.cambio)} PM (${s.motivo})`); break
    case 'primaria': p.bandos[s.lado].primaria = s.op; anotar(p, s.lado, 'mando', `${p.bandos[s.lado].nombre} elige su operación primaria en secreto`); break
    case 'objetivo': {
      const o = p.objetivos.find((x) => x.id === s.id)!
      Object.assign(o, s.cambio)
      if (s.texto) anotar(p, null, 'objetivo', s.texto)
      break
    }
    case 'marcador': p.marcadores.push({ id: `m${Date.now().toString(36)}${p.marcadores.length}`, tipo: s.tipo, lado: s.lado, ...s.pos }); break
    case 'quitarMarcador': p.marcadores = p.marcadores.filter((m) => m.id !== s.id); break
    case 'pieza': p.terreno = [...p.terreno.filter((z) => z.id !== s.pieza.id), s.pieza]; break
    case 'quitarPieza': p.terreno = p.terreno.filter((z) => z.id !== s.id); break
    case 'puntuar': p.bandos[s.lado].pv[s.op][s.punto - 1] = Math.max(0, s.pv); break
    case 'cerrarPunto': {
      for (const l of [0, 1] as Lado[]) {
        const b = p.bandos[l]
        anotar(p, l, 'puntos', `${b.nombre}, punto ${p.punto}: ${b.pv.critica[p.punto - 1]} PV críticos y ${b.pv.tactica[p.punto - 1]} tácticos`)
      }
      if (p.punto >= 4) {
        p.fase = 'fin'
        const [a, b] = [marcador(p, 0, true).total, marcador(p, 1, true).total]
        anotar(p, null, 'fase', a === b ? `Empate a ${a} PV` : `Gana ${p.bandos[a > b ? 0 : 1].nombre}, ${Math.max(a, b)} a ${Math.min(a, b)}`)
      } else { p.punto++; p.fase = 'iniciativa'; p.pases = 0 }
      break
    }
    case 'nota': anotar(p, s.lado ?? null, s.tipo ?? 'nota', s.texto); break
  }
  // Si el agente activo cae en mitad de su activación, esta termina.
  if (p.activa && unidad(p, p.activa.unidad).caida) cerrarActivacion(p)
  // Si un bando se queda sin agentes listos por una baja, el turno avanza.
  if (p.fase === 'tiroteo' && !p.activa && !listas(p, 0).length && !listas(p, 1).length) abrirPuntuacion(p)
  return p
}

/* ───────── listas de comando ───────── */
export function validarLista(e: Equipo, agentes: SeleccionAgente[], objetos: string[]): string[] {
  const f: string[] = [], c = e.composicion
  const lideres = agentes.filter((s) => e.agentes.find((a) => a.id === s.agente)?.lider).length
  if (c.total && agentes.length !== c.total) f.push(agentes.length < c.total ? `Faltan ${c.total - agentes.length} agentes (${agentes.length} de ${c.total})` : `Sobran ${agentes.length - c.total} agentes`)
  if (e.agentes.some((a) => a.lider) && lideres !== c.lideres) f.push(lideres ? 'Hay más líderes de los permitidos' : 'Falta el líder')
  for (const a of e.agentes) {
    const n = agentes.filter((s) => s.agente === a.id).length
    if (n > a.max) f.push(`${a.nombre}: máximo ${a.max}`)
  }
  for (const q of c.cupos ?? []) {
    const n = agentes.filter((s) => e.agentes.find((a) => a.id === s.agente)?.cupo === q.id).length
    if (n > q.max) f.push(`${q.nombre}: máximo ${q.max} (llevas ${n})`)
  }
  if (objetos.length > maximoObjetos) f.push(`Máximo ${maximoObjetos} opciones de equipo`)
  if (!agentes.length) f.push('Elige al menos un agente')
  return f
}

/** Comando válido de partida: líder y un agente de cada, respetando cupos y máximos. */
export function listaSugerida(e: Equipo): SeleccionAgente[] {
  const total = e.composicion.total || Math.min(10, e.agentes.length)
  const r: SeleccionAgente[] = []
  const nueva = (a: Agente) => ({ agente: a.id, opcion: a.opciones?.[0]?.id ?? null })
  const cabe = (a: Agente) => {
    const q = e.composicion.cupos?.find((x) => x.id === a.cupo)
    return r.filter((s) => s.agente === a.id).length < a.max && (!q || r.filter((s) => e.agentes.find((x) => x.id === s.agente)?.cupo === q.id).length < q.max)
  }
  const lider = e.agentes.find((a) => a.lider)
  if (lider) r.push(nueva(lider))
  for (const a of e.agentes) if (!a.lider && r.length < total && cabe(a)) r.push(nueva(a))
  for (let v = 0; v < total && r.length < total; v++) for (const a of e.agentes) if (!a.lider && r.length < total && cabe(a)) r.push(nueva(a))
  return r
}
