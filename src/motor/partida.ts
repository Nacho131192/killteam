import type { Agente, Arma, Equipo, Lado, Orden, Habilidad, Doble, Efecto, Mueve } from '../tipos'
import reglas from '../data/reglas.json'
import universal from '../data/equipo-universal.json'
import misiones from '../data/misiones.json'
import { migrarPartida, VERSION_PARTIDA, type Leido } from './versiones'
import { normal } from './reglasArma'
import { cruzaPieza, distancia, distanciaPieza, enTablero, radioPeana, separacion, type ClaseTerreno, type Disco, type Pieza, type Punto } from './geometria'
import { sinRepetir, type Asalto, type AsaltoDisparo, type AsaltoLucha } from './asalto'

export type Fase = 'despliegue' | 'iniciativa' | 'gambitos' | 'tiroteo' | 'puntuacion' | 'fin'
export type Operacion = 'critica' | 'tactica' | 'bajas'

export interface EfectoVivo { id: string; nombre: string; lpa?: number; /** propia = hasta el inicio de su siguiente activación */ caduca: 'activacion' | 'punto' | 'partida' | 'propia' }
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
  /** Espera fuera de la mesa por una regla de su equipo */
  reserva?: boolean
  /** Lo gastado en este punto por quien se activa varias veces */
  turnos?: { punto: number; veces: number; pa: number; mov: number }
  /** Punto de inflexión en el que entró desde la reserva */
  entro?: number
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
export interface Marcador extends Punto { id: string; tipo: string; lado: Lado; /** Activaciones que le quedan (humo) */ dura?: number; /** Puntos que acumula, que son también su alcance en pulgadas (Indukzión) */ puntos?: number }
export interface Activa { unidad: string; pa: number; hechas: string[]; movido: number; reaccion: boolean; /** Armas con las que ya ha disparado */ armas?: string[] }
/** Último desplazamiento, para dibujar su vector y animarlo igual en las dos pantallas. */
export interface Rastro { unidad: string; accion: string; ruta: Punto[] }
export interface Entrada { n: number; punto: number; lado: Lado | null; tipo: string; texto: string }

/** Niveles de la IA. Todos juegan con las mismas reglas, dados e información pública. */
export type Nivel = 'recluta' | 'veterano' | 'tactico' | 'elite'
export interface Partida {
  /** Versión del formato; ver versiones.ts */
  schemaVersion: number
  id: string
  creada: string
  nombre: string
  /** tablero = posiciones y línea de visión en pantalla; mesa = todo se mide sobre la mesa física */
  modo: 'tablero' | 'mesa'
  instruccion?: boolean
  /** Qué bandos lleva la IA y con qué nivel */
  ias?: [Nivel | null, Nivel | null]
  /** Bando de quien tiene la cuenta, si dos personas comparten pantalla. Sin él, la batalla no suma a sus totales */
  cuenta?: Lado | null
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
  asalto: Asalto | null
  rastro: Rastro | null
  /** Tirada de iniciativa pendiente de decidir */
  tirada: [number, number] | null
  /** Crece con cada cambio: sirve para detectar versiones atrasadas */
  rev: number
  registro: Entrada[]
}

export interface SeleccionAgente { agente: string; opcion: string | null; nombre?: string }
export interface Lista { schemaVersion?: number; id: string; nombre: string; equipo: string; agentes: SeleccionAgente[]; objetos: string[]; tactica?: string }
export interface Alta {
  nombre: string
  modo: Partida['modo']
  mapa: string
  critica: string
  cerrado?: boolean
  instruccion?: boolean
  ias?: [Nivel | null, Nivel | null]
  cuenta?: Lado | null
  /** Terreno generado en lugar de un mapa fijo */
  terreno?: { suelo: string; terreno: Omit<Pieza, 'id'>[]; objetivos: number[][] }
  bandos: [AltaBando, AltaBando]
}
export interface AltaBando { nombre: string; equipo: Equipo; agentes: SeleccionAgente[]; objetos: string[]; tactica: string }

export const clases = misiones.terrenos as Record<string, ClaseTerreno>
export const otro = (l: Lado) => (1 - l) as Lado
let contador = 0
export const nuevoId = (p = 'x') => `${p}-${Date.now().toString(36)}-${(contador++).toString(36)}`

/* ───────── consultas ───────── */
export const unidad = (p: Partida, id: string) => p.unidades.find((u) => u.id === id)!
const conAtributos = new WeakMap<Agente, Map<string, Agente>>()
/** La ficha con lo que cambien sus armas: un escudo, por ejemplo, mejora la Salvación. */
export function fichaCon(a: Agente, opcion: string | null): Agente {
  const o = opcion ? a.opciones?.find((x) => x.id === opcion) : undefined
  if (!o?.atributos) return a
  let m = conAtributos.get(a)
  if (!m) conAtributos.set(a, (m = new Map()))
  if (!m.has(o.id)) m.set(o.id, { ...a, ...o.atributos })
  return m.get(o.id)!
}
/** Quién dirige de verdad el comando: en algunos equipos, llevar a ciertos agentes releva al líder de costumbre. */
export function esLider(p: Partida, u: Unidad): boolean {
  const r = p.equipos[u.lado].composicion.relevo
  return r?.length && p.unidades.some((x) => x.lado === u.lado && r.includes(x.agente)) ? r.includes(u.agente) : !!agenteDe(p, u).lider
}
export const agenteDe = (p: Partida, u: Unidad): Agente => fichaCon(p.equipos[u.lado].agentes.find((a) => a.id === u.agente)!, u.opcion)
/** Agentes listos que siguen fuera de la mesa y si alguno puede entrar ya. */
export function entradas(p: Partida, l: Lado): { fuera: Unidad[]; pueden: boolean; motivo: string | null } {
  const r = p.equipos[l].reserva, mias = listas(p, l), fuera = mias.filter((u) => u.reserva), dentro = p.unidades.filter((u) => u.lado === l && u.entro === p.punto).length
  const motivo = !r || !fuera.length ? null : r.porPunto && dentro >= r.porPunto ? `Ya han entrado ${r.porPunto} en este punto` : r.alFinal && mias.length > fuera.length ? 'Antes tienes que activar a los que están en la mesa' : null
  return { fuera, pueden: fuera.length > 0 && !motivo, motivo }
}
export const vivas = (p: Partida, l: Lado) => p.unidades.filter((u) => u.lado === l && !u.caida)
export const listas = (p: Partida, l: Lado) => vivas(p, l).filter((u) => u.lista)
export const lesionado = (p: Partida, u: Unidad) => u.heridas < agenteDe(p, u).heridas / 2
/** Lesión que penaliza: las Campanas de la plaga la anulan. */
export const penaliza = (p: Partida, u: Unidad) => lesionado(p, u) && !p.bandos[u.lado].equipo.includes('campanas')
export function lpaDe(p: Partida, u: Unidad) {
  const suma = u.efectos.reduce((s, e) => s + (e.lpa ?? 0), 0)
  return Math.max(0, agenteDe(p, u).lpa + reglasDe(p, u).reduce((s, h) => s + (h.lpa ?? 0), 0) + Math.max(-1, Math.min(1, suma)))
}
const varias = (p: Partida, u: Unidad) => reglasDe(p, u).find((h) => h.activaciones)?.activaciones
const gastado = (p: Partida, u: Unidad) => (u.turnos?.punto === p.punto ? u.turnos : { punto: p.punto, veces: 0, pa: 0, mov: 0 })
/** Límites de quien ha entrado desde la reserva en este mismo punto */
const topeEntrada = (p: Partida, u: Unidad) => (u.entro === p.punto ? p.equipos[u.lado].reserva?.tope : undefined)
/** PA que puede gastar en esta activación. Casi siempre es su LPA; quien se activa varias veces la reparte. */
export function paDe(p: Partida, u: Unidad): number { const r = varias(p, u), lpa = Math.min(lpaDe(p, u), topeEntrada(p, u)?.pa ?? Infinity); return r ? Math.max(0, Math.min(r.pa, lpa - gastado(p, u).pa)) : lpa }
/** Ardid Contagio del rival: envenenado a 3" de uno de los suyos, o a 3" de su Portaicono. */
export function contagiado(p: Partida, u: Unidad): boolean {
  const rival = otro(u.lado), d = u.pos && { ...u.pos, r: radioPeana(agenteDe(p, u).peana) }
  if (p.modo === 'mesa' || !d || !p.bandos[rival].ardides.includes('contagio')) return false
  return vivas(p, rival).some((e) => {
    const o = e.pos && { ...e.pos, r: radioPeana(agenteDe(p, e).peana) }
    return !!o && separacion(d, o) <= 3 && (!!u.fichas.veneno || agenteDe(p, e).habilidades.some((h) => /^icono del contagio/.test(normal(h.nombre))))
  })
}
/** Escaneado: por ficha o por estar a 8" de un rival con el auspex activo. */
export function escaneado(p: Partida, u: Unidad): boolean {
  const d = u.pos && { ...u.pos, r: radioPeana(agenteDe(p, u).peana) }
  return !!u.fichas.escaneado || (!!d && vivas(p, otro(u.lado)).some((e) => e.pos && e.efectos.some((x) => x.id === 'auspex') && separacion(d, { ...e.pos, r: radioPeana(agenteDe(p, e).peana) }) <= 8))
}
/** El peor Impactar por lesión y por Contagio no se suma. */
export const penalizaImpactar = (p: Partida, u: Unidad) => penaliza(p, u) || contagiado(p, u)
/** Dentro del alcance de un marcador de Indukzión: impacta 1 peor y mueve 2" menos, y se suma a estar lesionado. */
export const enOnda = (p: Partida, u: Unidad) => p.marcadores.some((m) => { const d = m.puntos ? disco(p, u) : null; return !!d && Math.hypot(d.x - m.x, d.y - m.y) - d.r <= m.puntos! })
/** Cuánto empeora el Impactar de todas sus armas ahora mismo */
export const peorImpactar = (p: Partida, u: Unidad) => Number(penalizaImpactar(p, u)) + Number(enOnda(p, u))
export const movDe = (p: Partida, u: Unidad) => Math.max(2, agenteDe(p, u).mov - (penaliza(p, u) ? 2 : 0) - (contagiado(p, u) ? 2 : 0) - (enOnda(p, u) ? 2 : 0))
export const disco = (p: Partida, u: Unidad): Disco | null => (u.pos ? { ...u.pos, r: radioPeana(agenteDe(p, u).peana) } : null)
const conClaves = (a: Agente, claves?: string[]) => { const suyas = a.palabras.map(normal), cumple = (c: string) => (c.startsWith('!') ? !suyas.includes(normal(c.slice(1))) : suyas.includes(normal(c))); return !claves?.length || (claves.every((c) => c.startsWith('!')) ? claves.every(cumple) : claves.some(cumple)) }
export const efectosDe = (x: { efecto?: Efecto; efectos?: Efecto[] }): Efecto[] => [...(x.efecto ? [x.efecto] : []), ...(x.efectos ?? [])]
type Fuente = { id: string; nombre: string; efecto?: Efecto; efectos?: Efecto[]; mueve?: Mueve | Mueve[] }
/** Todo lo que ahora mismo puede mejorar a ese agente: gambitos, ardides en juego, equipo, reglas y habilidades. */
export function fuentesDe(p: Partida, u: Unidad): Fuente[] {
  const b = p.bandos[u.lado], e = p.equipos[u.lado]
  return [
    ...(e.gambitos?.opciones.filter((g) => b.gambitos.includes(g.id) || u.efectos.some((x) => x.id === `g-${g.id}`)) ?? []),
    ...e.ardides.filter((a) => b.ardides.includes(a.id)), ...objetosDisponibles(e).filter((o) => b.equipo.includes(o.id)),
    ...reglasDe(p, u).map((h) => ({ ...h, id: h.nombre })),
  ]
}
const prueba = (patron: string | undefined, w: Arma) => !patron || new RegExp(patron, 'i').test(normal(w.nombre)) || new RegExp(patron, 'i').test(w.nombre)
export const sirveA = (f: Efecto, w: Arma) => (!f.tipo || f.tipo === w.tipo) && prueba(f.arma, w)
/** Silenciosa de serie o porque se la da ahora mismo una regla sin condiciones. */
export const esSilenciosa = (p: Partida, u: Unidad, w: Arma) => w.reglas.some((r) => /^silenciosa/.test(normal(r))) || fuentesDe(p, u).some((x) => efectosDe(x).some((f) => f.en === 'disparar' && !f.condicion && f.reglas?.some((r) => /^silenciosa/.test(normal(r))) && sirveA(f, w)))
/** Habilidades propias y reglas de equipo que valen para ese agente. */
export const reglasDe = (p: Partida, u: Unidad): Habilidad[] => {
  const a = agenteDe(p, u)
  return [...p.equipos[u.lado].reglas.filter((r) => conClaves(a, r.claves)), ...a.habilidades].filter((r) => !r.desde || p.punto >= r.desde)
}
const doblesDe = (p: Partida, u: Unidad): Doble[] => reglasDe(p, u).flatMap((h) => (h.doble ? [h.doble] : []))
/** Si con esas dos armas se puede disparar dos veces, y cuántos PA de más cuesta la segunda. */
export function segundoDisparo(p: Partida, u: Unidad, primera: Arma, w: Arma, movido: boolean): { motivo: string | null; pa: number } {
  const t = (x: Arma) => normal(`${x.nombre} [${x.reglas.join(', ')}]`), si = (patron: string, x: Arma) => new RegExp(patron).test(t(x))
  const xs = doblesDe(p, u).flatMap(({ disparar: d }) => {
    if (!d) return []
    const motivo = d.sinMover && movido ? 'Ya se ha movido: no puede disparar dos veces' : d.ambas && !(si(d.ambas, primera) && si(d.ambas, w)) ? 'No vale para el segundo disparo' : d.arma && !si(d.arma, primera) && !si(d.arma, w) ? 'Una de las dos armas tiene que ser otra' : d.una && si(d.una, primera) === si(d.una, w) ? 'Solo una de las dos puede ser esa arma' : d.distintas && primera.id === w.id && si(d.distintas, w) ? 'Esa arma no se repite' : null
    return [{ motivo, pa: d.paExtra && si(d.paExtra, primera) && si(d.paExtra, w) ? 1 : 0 }]
  })
  return xs.sort((a, b) => +!!a.motivo - +!!b.motivo || a.pa - b.pa)[0] ?? { motivo: 'Ya ha disparado en esta activación', pa: 0 }
}
/** PA que cuesta disparar ahora con esa arma. */
export function paDisparo(p: Partida, u: Unidad, w: Arma): number {
  const a = p.activa, id = a?.unidad === u.id ? a.armas?.[0] : undefined, primera = id && armasDe(p, u).find((x) => x.id === id)
  return primera ? 1 + segundoDisparo(p, u, primera, w, a!.movido > 0).pa : 1
}
export const tieneRegla = (p: Partida, l: Lado, patron: RegExp) => p.equipos[l].reglas.some((r) => patron.test(normal(r.nombre)))

/** null = en mesa física la app no lo sabe. */
export function enemigosEncima(p: Partida, u: Unidad): Unidad[] | null {
  const d = disco(p, u)
  if (p.modo === 'mesa' || !d) return null
  return vivas(p, otro(u.lado)).filter((e) => { const o = disco(p, e); return o && separacion(d, o) <= 1 })
}

/** Con esto contraataca quien no lleva nada: ningún dado. */
const SIN_ARMAS: Arma = { id: 'sin-armas', nombre: 'Sin armas', tipo: 'cuerpo', ataques: 0, impactar: 6, dano: [0, 0], reglas: [] }
export function armasDe(p: Partida, u: Unidad): Arma[] {
  const a = agenteDe(p, u), b = p.bandos[u.lado]
  const op = a.opciones?.find((o) => o.id === u.opcion)
  const propias = op ? a.armas.filter((x) => op.armas.includes(x.id)) : a.armas
  const objetos = objetosDisponibles(p.equipos[u.lado]).filter((o) => b.equipo.includes(o.id) && o.armas && conClaves(a, o.claves))
  const extra = objetos.flatMap((o) => (o.usos && (b.usosEquipo[o.id] ?? 0) >= o.usos ? [] : o.armas!))
  const deOficio = (universal.objetos as unknown as Objeto[]).flatMap((o) => o.armas ?? []).filter((w, i, xs) => xs.findIndex((x) => x.id === w.id) === i && !extra.some((x) => x.id === w.id) && ['frag', 'perforante'].some((t) => normal(w.nombre) === `granada ${t}` && granadero(p, u, t)))
  const todas = [...propias, ...deOficio, ...reglasDe(p, u).flatMap((h) => h.armas ?? []), ...extra]
  return todas.some((w) => w.tipo === 'cuerpo') ? todas : [...todas, SIN_ARMAS]
}
const cuentaPunto = (p: Partida, w: Arma) => `arma:${w.limite?.grupo ?? w.id}:${p.punto}`, cuentaBatalla = (w: Arma) => `arma:${w.id}`
/** El comando ya ha gastado los usos de esa arma en este punto o en la batalla. */
export function agotada(p: Partida, u: Unidad, w: Arma): boolean {
  const l = w.limite, usos = p.bandos[u.lado].usosEquipo
  return !!l && ((!!l.porPunto && (usos[cuentaPunto(p, w)] ?? 0) >= l.porPunto) || (!!l.porBatalla && (usos[cuentaBatalla(w)] ?? 0) >= l.porBatalla))
}
/** Suceso de activar, con la tirada de veneno si el rival la pide. */
export const activar = (p: Partida, u: Unidad, orden: Orden, azar: () => number = Math.random): Suceso => ({ t: 'activar', unidad: u.id, orden, ...(u.fichas.veneno && p.equipos[otro(u.lado)].reglas.some((r) => r.veneno) ? { veneno: 1 + Math.floor(azar() * 3) } : {}) })

/** Las granadas que un Granadero lanza sin gastar equipo son las que nombra su regla. */
export const granadero = (p: Partida, u: Unidad, tipo: string) => agenteDe(p, u).habilidades.some((h) => /^granadero/.test(normal(h.nombre)) && normal(h.texto).includes(tipo))
/** De dónde sale una granada especial: del equipo elegido (con sus usos) o de la regla Equipo adaptable. */
export function fuenteGranada(p: Partida, u: Unidad, tipo: 'humo' | 'aturdidora'): { objeto?: string; clave?: string } | null {
  const b = p.bandos[u.lado], clave = `adaptable-${tipo}`
  if (agenteDe(p, u).habilidades.some((h) => /^equipo adaptable|^kachivachez/.test(normal(h.nombre))) && !b.ardides.includes(clave)) return { clave }
  if (granadero(p, u, tipo)) return {}
  const propia = tipo === 'humo' ? 'u-granadas-humo' : 'u-granadas-aturdidoras'
  if (b.equipo.includes(propia) && (b.usosEquipo[propia] ?? 0) < 2) return { objeto: propia }
  // La opción mixta trae una de cada: se cuenta por separado.
  if (b.equipo.includes('u-granadas-mixtas') && !b.usosEquipo[`u-granadas-mixtas:${tipo}`]) return { objeto: `u-granadas-mixtas:${tipo}` }
  return null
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
    if (d && distancia(d, o) - d.r - 0.79 <= 1) suma[u.lado] += lpaDe(p, u) + reglasDe(p, u).reduce((s, h) => s + (h.control ?? (/portador del icono|icon bearer/.test(normal(h.nombre)) ? 1 : 0)), 0)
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

/** PV tácticos que corresponden ahora según las operaciones de la app. null = hay que apuntarlos a mano. */
export function propuestaTactica(p: Partida, l: Lado, tactica = p.bandos[l].tactica): number | null {
  if (tactica === 'carta') return null
  if (p.punto < 2 && tactica !== 'cabeza') return 0
  const ancho = 30, mios = vivas(p, l).map((u) => ({ u, d: disco(p, u) })).filter((x): x is { u: Unidad; d: Disco } => !!x.d)
  const rivales = vivas(p, otro(l)).map((u) => disco(p, u)).filter((x): x is Disco => !!x)
  const enSuelo = (d: Disco, lado: Lado) => (lado === 0 ? d.x + d.r <= ancho / 2 : d.x - d.r >= ancho / 2)
  if (p.modo === 'mesa') return null
  switch (tactica) {
    case 'cuna': return Math.min(2, mios.filter(({ d }) => enSuelo(d, otro(l)) && !rivales.some((e) => separacion(d, e) <= 1)).length)
    case 'ojos': return Number(mios.some(({ d }) => enSuelo(d, otro(l)) && d.y < 11)) + Number(mios.some(({ d }) => enSuelo(d, otro(l)) && d.y >= 11))
    case 'muralla': { const propio = [...p.objetivos].sort((a, b) => (l === 0 ? a.x - b.x : b.x - a.x))[0]; return Number(!rivales.some((d) => (l === 0 ? d.x - d.r < ancho / 2 : d.x + d.r > ancho / 2))) + Number(!!propio && controlDe(p, propio) === l) }
    case 'cabeza': {
      const caidos = (x: Lado) => p.registro.filter((r) => r.tipo === 'baja' && r.punto === p.punto && r.lado === x).length, us = p.unidades.filter((u) => u.lado === otro(l)), jefe = us.find((u) => esLider(p, u)) ?? [...us].sort((a, b) => agenteDe(p, b).heridas - agenteDe(p, a).heridas)[0]
      const cae = jefe?.caida && p.registro.some((r) => r.tipo === 'baja' && r.punto === p.punto && r.texto.startsWith(`${jefe.nombre} cae`))
      return (cae ? 2 : 0) + Number(caidos(otro(l)) > caidos(l))
    }
  }
  return null
}

/* ───────── acciones de la activación ───────── */
export interface AccionBasica { id: string; nombre: string; pa: number; mueve?: boolean; texto: string; impide: string }
export const basicas = reglas.acciones as AccionBasica[]
export interface Permiso { ok: boolean; motivo?: string }
const no = (motivo: string): Permiso => ({ ok: false, motivo })

/** PA de una acción básica para ese agente. */
export const costeBasica = (p: Partida, u: Unidad, id: string): number => reglasDe(p, u).find((h) => h.cuesta?.[id] !== undefined)?.cuesta![id] ?? basicas.find((b) => b.id === id)?.pa ?? 1
export function puede(p: Partida, id: string, coste?: number, como?: string): Permiso {
  const a = p.activa
  if (!a) return no('Activa primero a un agente')
  const pa = coste ?? costeBasica(p, unidad(p, a.unidad), id)
  const u = unidad(p, a.unidad), tipo = como ?? id
  const encima = enemigosEncima(p, u), hay = (x: string) => a.hechas.includes(x)
  const limite = a.reaccion ? 1 : paDe(p, u)
  if (basicas.some((x) => x.id === id) && reglasDe(p, u).some((h) => h.veta?.includes(id))) return no('No la tiene este agente')
  if (a.pa + pa > limite) return no(a.reaccion ? 'Al reaccionar solo hay una acción de 1 PA' : `No le quedan PA (${limite - a.pa} de ${limite})`)
  if (a.reaccion && id === 'guardia') return no('No puede ponerse en guardia al reaccionar')
  const veces = a.hechas.filter((x) => x === tipo).length
  if (veces) {
    const otra = tipo === 'disparar' ? 'combatir' : 'disparar', dos = doblesDe(p, u).some((d) => (tipo === 'combatir' ? d.combatir : tipo === 'disparar' ? d.disparar && !(d.disparar.sinMover && a.movido > 0) : false))
    if (!dos || veces > 1 || a.hechas.filter((x) => x === otra).length > 1) return no('Ya ha hecho esta acción en esta activación')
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
      if (oculto && !armasDe(p, u).some((w) => w.tipo === 'distancia' && esSilenciosa(p, u, w))) return no('Oculto: solo con un arma Silenciosa')
      if (trabado) return no('Tiene un enemigo encima')
      break
    case 'combatir':
      if (id === 'combatir' && !armasDe(p, u).some((w) => w.tipo === 'cuerpo' && w.ataques > 0)) return no('No lleva armas de combate')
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
  return alcanceDe(p, unidad(p, p.activa!.unidad), id, p.activa!.reaccion)
}
export function alcanceDe(p: Partida, u: Unidad, id: string, reaccion = false): number {
  const mov = movDe(p, u)
  const extra = id === 'reposicionarse' && p.bandos[u.lado].gambitos.includes('golpead-deprisa') ? 1 : 0
  const mas = extra + fuentesDe(p, u).flatMap((x) => x.mueve ?? []).reduce((s, m) => s + ((m.en ?? ['reposicionarse', 'cargar', 'retroceder']).includes(id as 'cargar') ? m.mas : 0), 0), r = varias(p, u)
  const libre = r?.mov === undefined ? Infinity : Math.max(0, r.mov - gastado(p, u).mov - (p.activa?.unidad === u.id ? p.activa.movido : 0))
  const entra = topeEntrada(p, u), quedaEntrada = entra ? Math.max(0, entra.mov - (p.activa?.unidad === u.id ? p.activa.movido : 0)) : Infinity
  const max = Math.min(libre, quedaEntrada, (id === 'correr' ? 3 : id === 'cargar' ? mov + 2 : mov) + mas)
  return reaccion ? Math.min(2, max) : max
}

/** Pulgadas de más por trepar o cruzar terreno, con su explicación. */
export function costeTerreno(p: Partida, u: Unidad, ruta: Punto[]): { extra: number; motivos: string[]; trepa: boolean } {
  let extra = 0, trepa = false
  const motivos: string[] = [], r = radioPeana(agenteDe(p, u).peana)
  for (const z of p.terreno) {
    const c = clases[z.tipo]
    if (!c) continue
    const tramos = ruta.slice(1).map((q, i) => [ruta[i], q] as const), cruza = tramos.some(([a, b]) => cruzaPieza(a, b, z))
    if (z.tipo === 'alambre') { if (tramos.some(([a, b]) => cruzaPieza(a, b, z) || distanciaPieza(b, z) - r <= 1)) { extra += 1; motivos.push(`+1" por ${c.nombre.toLowerCase()}`) } continue }
    // Quien ya está encima se deja caer: hasta 2" de altura no cuestan.
    if (!cruza || distanciaPieza(ruta[0], z) === 0) { if (cruza && c.alto > 2) { extra += Math.ceil(c.alto - 2); motivos.push(`+${Math.ceil(c.alto - 2)}" por bajar de ${c.nombre.toLowerCase()}`) } continue }
    const sube = Math.max(2, Math.ceil(c.alto))
    extra += sube
    trepa = true
    motivos.push(`+${sube}" por trepar ${c.nombre.toLowerCase()}`)
  }
  return { extra, motivos, trepa }
}
export function validarDestino(p: Partida, id: string, u: Unidad, destino: Punto, coste: number, ruta: Punto[] = []): Permiso {
  const d: Disco = { ...destino, r: radioPeana(agenteDe(p, u).peana) }
  if (!enTablero(d)) return no('Se sale del tablero')
  // Vale también para quien aún no se ha activado: la IA planifica antes de mover.
  const max = alcanceDe(p, u, id, p.activa?.unidad === u.id && p.activa.reaccion)
  if (coste > max) return no(`Recorre ${coste}" y su máximo es ${max}"`)
  for (const o of p.unidades) {
    const e = !o.caida && o.id !== u.id && disco(p, o)
    if (e && distancia(d, e) < d.r + e.r - 0.02) return no(`Choca con ${o.nombre}`)
  }
  const enemigos = vivas(p, otro(u.lado)).map((e) => disco(p, e)).filter((x): x is Disco => !!x), encima = enemigos.some((x) => separacion(d, x) <= 1)
  if (id === 'correr' && ruta.length > 1 && costeTerreno(p, u, ruta).trepa) return no('Al Correr no se puede trepar')
  // Reposicionarse y Correr tampoco pueden atravesar zonas de control enemigas.
  if (id !== 'cargar' && id !== 'retroceder')
    for (let i = 1; i < ruta.length; i++) for (let k = 0; k <= 12; k++) {
      const q = { x: ruta[i - 1].x + ((ruta[i].x - ruta[i - 1].x) * k) / 12, y: ruta[i - 1].y + ((ruta[i].y - ruta[i - 1].y) * k) / 12, r: d.r }
      if (enemigos.some((x) => separacion(q, x) <= 1)) return no('El recorrido cruza una zona de control enemiga')
    }
  if (id === 'cargar' && !encima) return no('Debe acabar a 1" o menos de un enemigo')
  if (id !== 'cargar' && encima) return no('No puede acabar en zona de control enemiga')
  return { ok: true }
}

/* ───────── sucesos ───────── */
export type Suceso =
  | { t: 'colocar'; unidad: string; pos: Punto | null }
  | { t: 'autodesplegar'; lado: Lado; /** Cuántos agentes como mucho; sin indicarlo, todos */ cuantos?: number }
  | { t: 'terminarDespliegue' }
  /** Espera fuera de la mesa, o deja de esperar */
  | { t: 'reserva'; unidad: string; si: boolean }
  /** El agente pasa a otra ficha de su equipo y conserva el daño sufrido */
  | { t: 'transformar'; unidad: string; agente: string }
  | { t: 'iniciativa'; ganador: Lado; /** 1D3 por cada humo en mesa */ humos?: number[] }
  | { t: 'gambito'; lado: Lado; ids: string[] }
  | { t: 'ardid'; lado: Lado; id: string; pm: number }
  | { t: 'pasar'; lado: Lado }
  | { t: 'activar'; unidad: string; orden: Orden; /** Lo que saca el veneno que tira 1D3 */ veneno?: number }
  | { t: 'reaccionar'; unidad: string }
  | { t: 'sinReaccion' }
  | { t: 'accion'; id: string; nombre: string; pa: number; como?: string }
  | { t: 'mover'; id: string; nombre: string; pa: number; destino: Punto; coste: number; ruta?: Punto[] }
  | { t: 'tirada'; valores: [number, number] }
  | { t: 'asaltar'; asalto: Asalto }
  | { t: 'asalto'; cambio: Partial<AsaltoDisparo> | Partial<AsaltoLucha> }
  | { t: 'finAsalto' }
  | { t: 'usarObjeto'; lado: Lado; objeto?: string; clave?: string }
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
  | { t: 'marcador'; tipo: string; lado: Lado; pos: Punto; unico?: boolean; puntos?: number }
  | { t: 'quitarMarcador'; id: string }
  | { t: 'pieza'; pieza: Pieza }
  | { t: 'quitarPieza'; id: string }
  | { t: 'puntuar'; lado: Lado; op: 'critica' | 'tactica'; punto: number; pv: number }
  | { t: 'cerrarPunto' }
  | { t: 'nota'; texto: string; lado?: Lado; tipo?: string }

/** Fase en la que cada suceso tiene sentido. Los que no aparecen son correcciones de mesa y valen siempre. */
const FASE_DE: Partial<Record<Suceso['t'], Fase[]>> = {
  autodesplegar: ['despliegue'], terminarDespliegue: ['despliegue'], tirada: ['iniciativa'], iniciativa: ['iniciativa'], gambito: ['gambitos', 'tiroteo'], pasar: ['gambitos'], ardid: ['gambitos', 'tiroteo'],
  activar: ['tiroteo'], reaccionar: ['tiroteo'], sinReaccion: ['tiroteo'], accion: ['tiroteo'], mover: ['tiroteo'], terminarActivacion: ['tiroteo'], asaltar: ['tiroteo'], asalto: ['tiroteo'], finAsalto: ['tiroteo'],
  puntuar: ['puntuacion'], cerrarPunto: ['puntuacion'],
}
/** Motivo por el que un suceso no encaja con el estado actual, o null si es válido. */
export function rechazo(p: Partida, s: Suceso): string | null {
  const fases = FASE_DE[s.t]
  if (fases && !fases.includes(p.fase)) return `Eso no corresponde a la fase de ${p.fase}`
  const existe = (id: string) => p.unidades.some((u) => u.id === id)
  if ('unidad' in s && !existe(s.unidad)) return 'Ese agente no está en la partida'
  switch (s.t) {
    case 'transformar': { const u = unidad(p, s.unidad); return u.caida ? 'Ese agente ya ha caído' : !p.equipos[u.lado].agentes.some((a) => a.id === s.agente) ? 'Esa ficha no es de su equipo' : u.agente === s.agente ? 'Ya es esa ficha' : null }
    case 'terminarDespliegue': return p.modo === 'tablero' && p.unidades.some((u) => !u.pos && !u.reserva) ? 'Faltan agentes por desplegar' : null
    case 'colocar': { const u = unidad(p, s.unidad); return p.fase === 'tiroteo' && u.reserva && s.pos ? aunNoEntra(p, u) : null }
    case 'reserva': { const u = unidad(p, s.unidad); return u.caida ? 'Ese agente ya ha caído' : p.fase === 'despliegue' && s.si ? motivoReserva(p, u) : null }
    case 'gambito': return p.fase === 'gambitos' && p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'pasar': return p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'ardid': return p.bandos[s.lado].pm < s.pm ? 'No quedan puntos de mando' : s.id !== 'repeticion' && p.bandos[s.lado].ardides.includes(s.id) ? 'Ese ardid ya se ha usado en este punto' : p.fase === 'gambitos' && p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'activar': { const u = unidad(p, s.unidad); return p.activa ? 'Ya hay un agente activo' : u.caida || !u.lista ? `${u.nombre} no está listo` : u.lado !== p.turno ? 'No es el turno de ese bando' : u.reserva ? entradas(p, u.lado).motivo : null }
    case 'reaccionar': return p.activa ? 'Ya hay un agente activo' : puedenReaccionar(p, p.turno).some((u) => u.id === s.unidad) ? null : 'Ese agente no puede reaccionar'
    case 'accion': case 'mover': {
      if (!p.activa) return 'No hay ningún agente activo'
      if (p.asalto) return 'Resuelve antes el ataque en curso'
      const limite = p.activa.reaccion ? 1 : paDe(p, unidad(p, p.activa.unidad))
      return p.activa.pa + s.pa > limite ? 'No quedan puntos de acción' : null
    }
    case 'asaltar': return !p.activa ? 'No hay ningún agente activo' : p.asalto ? 'Ya hay un ataque en curso' : null
    case 'asalto': return p.asalto ? null : 'El ataque ya ha terminado'
    case 'terminarActivacion': return p.asalto ? 'Resuelve antes el ataque en curso' : !p.activa ? 'No hay ningún agente activo' : null
    case 'dano': return unidad(p, s.unidad).caida ? 'Ese agente ya ha caído' : null
  }
  return null
}
/** Adapta partidas de versiones anteriores y repara incoherencias. Devuelve null si no es una partida. */
/** Lee una partida de cualquier versión conocida y repara lo que no cuadre. Dice por qué si no se puede. */
export function leerPartida(x: unknown): Leido<Partida> {
  const l = migrarPartida(x)
  if (!l.ok) return l
  let p: Partida | null = null
  try { p = reparar(l.valor as Partida) } catch { /* datos incoherentes: se trata como rota */ }
  return p ? { ok: true, valor: p, migrado: l.migrado } : { ok: false, motivo: 'rota', version: VERSION_PARTIDA }
}
export const sanear = (x: unknown): Partida | null => { const l = leerPartida(x); return l.ok ? l.valor : null }
function reparar(o: Partida): Partida | null {
  if (!Array.isArray(o.unidades) || !Array.isArray(o.bandos) || o.bandos.length !== 2 || !Array.isArray(o.equipos) || o.equipos.length !== 2 || !o.equipos.every((e) => Array.isArray(e?.agentes)) || !Array.isArray(o.registro) || !Array.isArray(o.objetivos) || typeof o.punto !== 'number' || typeof o.id !== 'string') return null
  const p: Partida = { ...o, asalto: o.asalto ?? null, rastro: o.rastro ?? null, tirada: o.tirada ?? null, rev: o.rev ?? 0, terreno: o.terreno ?? [], marcadores: o.marcadores ?? [] }
  // Una misión retirada o de otra versión se sigue jugando con puntuación a mano.
  if (!misiones.criticas.some((c) => c.id === p.critica)) p.critica = 'mazo'
  for (const b of p.bandos) if (!misiones.tacticas.some((t) => t.id === b.tactica)) b.tactica = misiones.tacticas[0].id
  p.unidades = p.unidades.filter((u) => p.equipos[u.lado]?.agentes.some((a) => a.id === u.agente))
  if (!p.unidades.length) return null
  for (const u of p.unidades) {
    u.heridas = Math.max(0, Math.min(agenteDe(p, u).heridas, Number(u.heridas) || 0))
    u.caida = u.heridas === 0
    if (u.caida) u.lista = false
  }
  const vivo = (id?: string | null) => p.unidades.some((u) => u.id === id && !u.caida)
  if (p.activa && (p.fase !== 'tiroteo' || !vivo(p.activa.unidad))) p.activa = null
  if (p.asalto && !p.unidades.some((u) => u.id === p.asalto!.atacante)) p.asalto = null
  for (const m of p.objetivos) if (m.portador && !vivo(m.portador)) m.portador = null
  normalizar(p)
  return p
}

export function crearPartida(a: Alta): Partida {
  const fijo = misiones.mapas.find((m) => m.id === a.mapa) ?? misiones.mapas[0], mapa = a.terreno ? { ...a.terreno, id: 'azar' } : fijo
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
        opcion: s.opcion ?? ag.opciones?.[0]?.id ?? null, heridas: fichaCon(ag, s.opcion ?? ag.opciones?.[0]?.id ?? null).heridas, orden: 'ocultar' as Orden, lista: true, caida: false, reaccionado: false,
        pos: null, fichas: {}, efectos: [], usos: {},
      }
    })
  })
  const p: Partida = {
    schemaVersion: VERSION_PARTIDA, id: nuevoId('partida'), creada: new Date().toISOString(), nombre: a.nombre, modo: a.modo, instruccion: a.instruccion, ias: a.ias, cuenta: a.cuenta,
    mapa: mapa.id, suelo: mapa.suelo, critica: a.critica, cerrado: !!a.cerrado,
    equipos: [a.bandos[0].equipo, a.bandos[1].equipo],
    bandos: a.bandos.map((b) => ({
      nombre: b.nombre, equipo: b.objetos, pm: 2, usosEquipo: {}, gambitos: [], ardides: [], tactica: b.tactica, primaria: null,
      pv: { critica: [0, 0, 0, 0], tactica: [0, 0, 0, 0] }, inicial: b.agentes.length,
    })) as unknown as [Bando, Bando],
    unidades, terreno: mapa.terreno.map((z, i) => ({ ...z, id: `z${i}` })),
    objetivos: mapa.objetivos.map(([x, y], i) => ({ id: `o${i}`, x, y, portador: null, marca: null, control: null })),
    marcadores: [], punto: 1, fase: a.modo === 'mesa' ? 'iniciativa' : 'despliegue', iniciativa: null, turno: 0, pases: 0, activa: null, asalto: null, rastro: null, tirada: null, rev: 0, registro: [],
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

/** Evita callejones sin salida: si a quien le toca no le queda nada que hacer, pasa el turno o se cierra el punto. */
function normalizar(p: Partida) {
  if (p.fase !== 'tiroteo' || p.activa || p.asalto) return
  if (!listas(p, 0).length && !listas(p, 1).length) abrirPuntuacion(p)
  else if (!listas(p, p.turno).length && !puedenReaccionar(p, p.turno).length) p.turno = otro(p.turno)
}
/** Decide de quién es el turno después de una activación. */
/** Por qué todavía no puede entrar en la mesa quien espera fuera, o null si ya puede. */
export function aunNoEntra(p: Partida, u: Unidad): string | null { const d = p.equipos[u.lado].reserva?.desde ?? 1; return p.punto < d ? `${u.nombre} no puede entrar hasta el punto ${d}` : null }
/** Por qué ese agente no puede empezar fuera, o null si puede. */
export function motivoReserva(p: Partida, u: Unidad): string | null {
  const r = p.equipos[u.lado].reserva
  if (!r) return 'Su equipo no despliega en reserva'
  if (r.de && !r.de.includes(u.agente)) return `${u.nombre} tiene que empezar en la mesa`
  if (r.tercio) { const us = p.unidades.filter((x) => x.lado === u.lado), tope = Math.ceil(us.length / 3); return us.filter((x) => x.id !== u.id && x.reserva).length >= tope ? `Solo ${tope} pueden esperar fuera` : null }
  return vivas(p, u.lado).filter((x) => x.id !== u.id && !x.reserva).length < r.enMesa ? `Al menos ${r.enMesa} empiezan en la mesa` : null
}
/** Quiénes tienen que esperar fuera por obligación, eligiendo a los que menos falta hacen al principio. */
export function enReserva(p: Partida, l: Lado): Unidad[] {
  const r = p.equipos[l].reserva, us = vivas(p, l)
  if (!r?.obligatoria || us.some((u) => u.reserva)) return []
  const dentro = us.filter((u) => u.pos || (r.de && !r.de.includes(u.agente))), sobran = us.filter((u) => !dentro.includes(u)).sort((a, b) => +esLider(p, b) - +esLider(p, a))
  return sobran.slice(Math.max(0, r.enMesa - dentro.length))
}
function avanzarTurno(p: Partida, desde: Lado) {
  const rival = otro(desde)
  // Agotadas las entradas del punto, quien siga fuera queda usado.
  for (const l of [0, 1] as Lado[]) { const r = p.equipos[l].reserva, e = entradas(p, l); if (r?.porPunto && e.fuera.length && p.unidades.filter((u) => u.lado === l && u.entro === p.punto).length >= r.porPunto) for (const u of e.fuera) u.lista = false }
  if (!listas(p, 0).length && !listas(p, 1).length) return abrirPuntuacion(p)
  if (listas(p, rival).length || puedenReaccionar(p, rival).length) p.turno = rival
  else p.turno = desde
}
export function puedenReaccionar(p: Partida, l: Lado): Unidad[] {
  if (listas(p, l).length || !listas(p, otro(l)).length) return []
  return vivas(p, l).filter((u) => !u.lista && !u.reaccionado && (u.orden === 'trabar' || reglasDe(p, u).some((h) => h.reacciona)))
}
function abrirPuntuacion(p: Partida) {
  p.fase = 'puntuacion'
  p.activa = null
  p.marcadores = p.marcadores.filter((m) => m.dura === undefined)
  if (p.punto >= 2) for (const l of [0, 1] as Lado[]) p.bandos[l].pv.critica[p.punto - 1] = propuestaCritica(p, l)
  anotar(p, null, 'fase', `Termina el tiroteo del punto de inflexión ${p.punto}`)
}
function cerrarActivacion(p: Partida) {
  const a = p.activa
  if (!a) return
  const u = unidad(p, a.unidad)
  const r = a.reaccion ? undefined : varias(p, u), g = gastado(p, u)
  if (r) u.turnos = { punto: p.punto, veces: g.veces + 1, pa: g.pa + a.pa, mov: g.mov + a.movido }
  // Quien aún tiene otra activación en este punto sigue listo.
  u.lista = !!r && !u.caida && g.veces + 1 < r.veces && paDe(p, u) > 0
  if (a.reaccion) u.reaccionado = true
  else u.efectos = u.efectos.filter((e) => e.caduca !== 'activacion')
  p.activa = null
  // El humo con cuenta atrás se disipa por activaciones completadas.
  if (!a.reaccion) p.marcadores = p.marcadores.flatMap((m) => (m.dura === undefined ? [m] : m.dura > 1 ? [{ ...m, dura: m.dura - 1 }] : []))
  avanzarTurno(p, u.lado)
}

/** Aplica un suceso y devuelve una partida nueva. Nunca modifica la original. */
export function aplicar(previa: Partida, s: Suceso): Partida {
  const p: Partida = { ...structuredClone({ ...previa, equipos: null as unknown as Partida['equipos'] }), equipos: previa.equipos, rev: previa.rev + 1 }
  switch (s.t) {
    case 'colocar': { const u = unidad(p, s.unidad); if (u.reserva && s.pos) { u.reserva = false; if (p.fase === 'tiroteo') { u.entro = p.punto; anotar(p, u.lado, 'despliegue', `${u.nombre} entra en la mesa`) } } u.pos = s.pos; break }
    case 'reserva': { const u = unidad(p, s.unidad); u.reserva = s.si; if (s.si) { u.pos = null; if (p.fase !== 'despliegue') anotar(p, u.lado, 'despliegue', `${u.nombre} deja la mesa`) } break }
    case 'autodesplegar': {
      const sitios = sitiosDespliegue(p, s.lado)
      for (const u of enReserva(p, s.lado)) u.reserva = true
      for (const u of vivas(p, s.lado).filter((x) => !x.pos && !x.reserva).slice(0, s.cuantos ?? 99)) {
        const r = radioPeana(agenteDe(p, u).peana), libre = (q: Punto) => p.unidades.every((o) => { const d = o.id !== u.id && !o.caida && disco(p, o); return !d || Math.hypot(d.x - q.x, d.y - q.y) >= d.r + r }), base = sitios.get(u.id)!
        // Si la persona ya ha ocupado ese hueco, se busca el más cercano libre dentro de la franja.
        let mejor = base, cerca = Infinity
        if (!libre(base)) for (let x = r + 0.05; x <= 3 - r + 0.001; x += 0.2) for (let y = r + 0.05; y <= 22 - r; y += 0.4) { const q = { x: s.lado === 0 ? x : 30 - x, y }, d = Math.hypot(q.x - base.x, q.y - base.y); if (d < cerca && libre(q)) { cerca = d; mejor = q } }
        u.pos = mejor
      }
      break
    }
    case 'transformar': {
      const u = unidad(p, s.unidad), antes = agenteDe(p, u), perdidas = antes.heridas - u.heridas, propio = u.nombre !== antes.nombre && !u.nombre.startsWith(antes.nombre)
      u.agente = s.agente
      const n = agenteDe(p, u)
      u.opcion = n.opciones?.[0]?.id ?? null
      // Pierde tantas heridas como ya había perdido, pero transformarse no lo mata.
      u.heridas = Math.max(1, n.heridas - perdidas)
      if (!propio) u.nombre = u.nombre.replace(antes.nombre, n.nombre)
      anotar(p, u.lado, 'ficha', `${antes.nombre} se convierte en ${n.nombre}`)
      break
    }
    case 'terminarDespliegue':
      p.fase = 'iniciativa'
      anotar(p, null, 'fase', 'Despliegue completado. Todos los agentes empiezan ocultos')
      break
    case 'iniciativa': {
      p.iniciativa = s.ganador
      p.turno = s.ganador
      p.pases = 0
      p.tirada = null
      { let k = 0; p.marcadores = p.marcadores.map((m) => (m.tipo === 'humo' && m.dura === undefined && s.humos ? { ...m, dura: s.humos[k++] ?? 1 } : m)) }
      for (const l of [0, 1] as Lado[]) {
        const gana = p.punto === 1 || l === s.ganador ? 1 : 2
        p.bandos[l].pm += gana
        p.bandos[l].gambitos = []
        p.bandos[l].ardides = []
      }
      for (const u of p.unidades) if (!u.caida) { u.lista = true; u.reaccionado = false; u.efectos = u.efectos.filter((e) => e.caduca !== 'punto') }
      p.marcadores = p.marcadores.filter((m) => !['moscas', 'barrer'].includes(m.tipo))
      // En cada preparación, los marcadores con puntos pierden uno y a cero se retiran.
      p.marcadores = p.marcadores.flatMap((m) => (m.puntos === undefined ? [m] : m.puntos > 1 ? [{ ...m, puntos: m.puntos - 1 }] : []))
      p.fase = 'gambitos'
      anotar(p, s.ganador, 'fase', `${p.bandos[s.ganador].nombre} tiene la iniciativa en el punto ${p.punto}`)
      break
    }
    case 'tirada': p.tirada = s.valores; anotar(p, null, 'dados', `Iniciativa: ${s.valores[0]} contra ${s.valores[1]}`); break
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
      u.efectos = u.efectos.filter((e) => e.caduca !== 'propia')
      p.activa = { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: false }
      p.turno = u.lado
      anotar(p, u.lado, 'activar', `${u.nombre} se activa: ${s.orden === 'trabar' ? 'Trabarse' : 'Ocultarse'}`)
      if (u.fichas.veneno) herir(p, u, s.veneno ?? 1, 'veneno')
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
      p.rastro = { unidad: u.id, accion: s.id, ruta: s.ruta ?? (u.pos ? [u.pos, s.destino] : [s.destino]) }
      u.pos = s.destino
      for (const o of p.objetivos) if (o.portador === u.id) { o.x = s.destino.x; o.y = s.destino.y }
      anotar(p, u.lado, 'accion', `${u.nombre}: ${s.nombre}, ${s.coste}" (${s.pa} PA)`)
      break
    }
    case 'terminarActivacion': cerrarActivacion(p); break
    case 'asaltar': p.asalto = s.asalto; if (s.asalto.tipo === 'disparo' && p.activa) p.activa.armas = [...(p.activa.armas ?? []), s.asalto.arma]; break
    case 'asalto': p.asalto = { ...p.asalto!, ...s.cambio } as Asalto; break
    case 'finAsalto': p.asalto = null; break
    case 'usarObjeto': { const b = p.bandos[s.lado]; if (s.objeto) b.usosEquipo[s.objeto] = (b.usosEquipo[s.objeto] ?? 0) + 1; if (s.clave) b.ardides.push(s.clave); break }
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
      const w = armasDe(p, u).find((x) => x.id === s.arma)
      if (w?.limite) for (const k of [cuentaPunto(p, w), cuentaBatalla(w)]) b.usosEquipo[k] = (b.usosEquipo[k] ?? 0) + 1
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
    case 'marcador': if (s.unico) p.marcadores = p.marcadores.filter((m) => m.tipo !== s.tipo || m.lado !== s.lado); p.marcadores.push({ id: `m${Date.now().toString(36)}${p.marcadores.length}`, tipo: s.tipo, lado: s.lado, ...s.pos, ...(s.puntos ? { puntos: s.puntos } : {}) }); break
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
  // Si el agente activo cae, su activación termina en cuanto se resuelva el ataque en curso.
  if (p.activa && !p.asalto && unidad(p, p.activa.unidad).caida) cerrarActivacion(p)
  normalizar(p)
  return p
}

export function nuevoDisparo(p: Partida, arma: string, blanco: string, x: Pick<AsaltoDisparo, 'cond' | 'activas' | 'extras' | 'manual'>): AsaltoDisparo {
  return { tipo: 'disparo', atacante: p.activa!.unidad, arma, blanco, primario: { id: blanco, cubierto: x.cond.cubierto, ofuscado: x.cond.ofuscado }, hechos: [], ...x, ataque: null, defensa: null, repA: sinRepetir(), repD: sinRepetir(), resistencia: null, ajuste: 0, calor: null, movido: p.activa!.movido }
}
export function nuevaLucha(p: Partida, blanco: string, x: Pick<AsaltoLucha, 'armas' | 'apoyo' | 'quita' | 'manual'>): AsaltoLucha {
  return { tipo: 'lucha', atacante: p.activa!.unidad, blanco, ...x, dados: [null, null], rep: [sinRepetir(), sinRepetir()], lucha: null, cronica: [], movido: p.activa!.movido }
}

/* ───────── listas de comando ───────── */
type Cupo = NonNullable<Equipo['composicion']['cupos']>[number]
const enCupo = (e: Equipo, q: Cupo, s: SeleccionAgente) => (q.de ? q.de.some((x) => x === s.agente || x === `${s.agente}/${s.opcion}`) : e.agentes.find((a) => a.id === s.agente)?.cupo === q.id)
/** Selecciones que ocupa una lista: algunos agentes cuentan doble y otros, media. */
export const plazasDe = (e: Equipo, agentes: SeleccionAgente[]) => agentes.reduce((n, s) => n + (e.agentes.find((a) => a.id === s.agente)?.plazas ?? 1), 0)
/** Por qué no cabe ese agente en el comando, o null si cabe. */
export function noCabe(e: Equipo, agentes: SeleccionAgente[], a: Agente, opcion: string | null): string | null {
  const c = e.composicion, s = { agente: a.id, opcion }, n = agentes.filter((x) => x.agente === a.id).length, o = a.opciones?.find((x) => x.id === opcion)
  if (n >= a.max) return a.max === 0 ? (e.agentes.some((x) => x.transforma) ? 'Aparece en batalla' : 'No se recluta aquí') : a.max === 1 ? 'Ya está' : 'Máximo'
  if (a.lider && agentes.filter((x) => e.agentes.find((y) => y.id === x.agente)?.lider).length >= c.lideres) return 'Ya hay líder'
  if (o?.max && agentes.filter((x) => x.agente === a.id && x.opcion === opcion).length >= o.max) return 'Arma ya elegida'
  if (a.requiere && !agentes.some((x) => x.agente === a.requiere)) return `Necesita ${e.agentes.find((x) => x.id === a.requiere)?.nombre ?? a.requiere}`
  for (const q of c.cupos ?? []) if (enCupo(e, q, s) && agentes.filter((x) => enCupo(e, q, x)).length >= q.max) return 'Cupo lleno'
  return c.total && plazasDe(e, agentes) + (a.plazas ?? 1) > c.total + 1e-6 ? 'Completo' : null
}
/** Primera opción de armas con la que cabe; null si no lleva opciones, undefined si no cabe con ninguna. */
export const opcionQueCabe = (e: Equipo, agentes: SeleccionAgente[], a: Agente, orden = a.opciones ?? []): string | null | undefined => (a.opciones?.length ? orden.find((o) => !noCabe(e, agentes, a, o.id))?.id : noCabe(e, agentes, a, null) ? undefined : null)
export function validarLista(e: Equipo, agentes: SeleccionAgente[], objetos: string[]): string[] {
  const f: string[] = [], c = e.composicion, son = plazasDe(e, agentes), num = (n: number) => String(n).replace('.', ',')
  const lideres = agentes.filter((s) => e.agentes.find((a) => a.id === s.agente)?.lider).length
  // Una media plaza suelta puede quedar vacía: nadie está obligado a llenarla.
  if (c.total && (son > c.total + 1e-6 || son <= c.total - 1 + 1e-6)) f.push(son < c.total ? `Faltan ${num(c.total - son)} agentes (${num(son)} de ${c.total})` : `Sobran ${num(son - c.total)} agentes`)
  if (e.agentes.some((a) => a.lider) && lideres !== c.lideres) f.push(lideres ? 'Hay más líderes de los permitidos' : 'Falta el líder')
  for (const a of e.agentes) {
    const suyos = agentes.filter((s) => s.agente === a.id)
    if (suyos.length > a.max) f.push(`${a.nombre}: máximo ${a.max}`)
    if (suyos.length < (a.min ?? 0)) f.push(`${a.nombre}: ${a.min === 1 ? 'es obligatorio' : `tiene que haber ${a.min}`}`)
    if (a.requiere && suyos.length && !agentes.some((s) => s.agente === a.requiere)) f.push(`${a.nombre}: solo puede ir con ${e.agentes.find((x) => x.id === a.requiere)?.nombre ?? a.requiere}`)
    for (const o of a.opciones ?? []) { const n = suyos.filter((s) => s.opcion === o.id).length; if (o.max && n > o.max) f.push(`${a.nombre} con ${o.nombre.toLowerCase()}: máximo ${o.max}`) }
  }
  for (const q of c.cupos ?? []) {
    const n = agentes.filter((s) => enCupo(e, q, s)).length
    if (n > q.max) f.push(`${q.nombre}: máximo ${q.max} (llevas ${n})`)
    if (n < (q.min ?? 0)) f.push(`${q.nombre}: mínimo ${q.min}`)
  }
  if (objetos.length > maximoObjetos) f.push(`Máximo ${maximoObjetos} opciones de equipo`)
  if (!agentes.length) f.push('Elige al menos un agente')
  return f
}
/**
 * Arma un comando legal siguiendo un orden de preferencia: líder, obligatorios, uno de cada y luego repeticiones.
 * Si las plazas dobles o medias dejan un hueco imposible, lo reintenta sin ellas.
 */
export function armarComando(e: Equipo, orden: Agente[] = e.agentes, opciones: (a: Agente) => NonNullable<Agente['opciones']> = (a) => a.opciones ?? []): SeleccionAgente[] {
  const total = e.composicion.total || Math.min(10, e.agentes.reduce((n, a) => n + a.max, 0))
  const intento = (vale: (a: Agente) => boolean) => {
    const r: SeleccionAgente[] = [], mete = (a: Agente) => { if (plazasDe(e, r) + (a.plazas ?? 1) > total + 1e-6) return false; const o = opcionQueCabe(e, r, a, opciones(a)); if (o === undefined) return false; r.push({ agente: a.id, opcion: o }); return true }
    for (let n = 0; n < e.composicion.lideres; n++) orden.some((a) => a.lider && mete(a))
    for (const a of orden) for (let n = r.filter((s) => s.agente === a.id).length; n < (a.min ?? 0); n++) mete(a)
    for (const q of e.composicion.cupos ?? []) for (let n = r.filter((s) => enCupo(e, q, s)).length; n < (q.min ?? 0); n++) orden.some((a) => (enCupo(e, q, { agente: a.id, opcion: null }) || a.opciones?.some((o) => enCupo(e, q, { agente: a.id, opcion: o.id }))) && mete(a))
    for (let v = 0, sigue = true; sigue && v < 40; v++) { sigue = false; for (const a of orden) if (vale(a) && r.filter((s) => s.agente === a.id).length <= v && mete(a)) sigue = true }
    return r
  }
  const primero = intento(() => true)
  if (Math.abs(plazasDe(e, primero) - total) < 1e-6) return primero
  const raros = orden.filter((a) => (a.plazas ?? 1) !== 1)
  // Con pocos agentes de plaza rara basta probar qué combinación encaja.
  for (let m = (1 << Math.min(raros.length, 6)) - 2; m >= 0; m--) { const r = intento((a) => !raros.includes(a) || !!(m & (1 << raros.indexOf(a)))); if (Math.abs(plazasDe(e, r) - total) < 1e-6 && !validarLista(e, r, []).length) return r }
  return primero
}
/** Comando válido de partida: líder y un agente de cada, respetando cupos y máximos. */
export const listaSugerida = (e: Equipo): SeleccionAgente[] => armarComando(e)
