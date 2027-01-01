import type { Agente, Arma, Cerca, Equipo, Lado, Libre, Orden, Habilidad, Doble, Efecto, Rasgo, Usable, Vigente } from '../tipos'
import reglas from '../data/reglas.json'
import universal from '../data/equipo-universal.json'
import misiones from '../data/misiones.json'
import { migrarPartida, VERSION_PARTIDA, type Leido } from './versiones'
import { normal } from './reglasArma'
import { aTramo, cruzaPieza, distancia, enControl, distanciaPieza, enTablero, radioPeana, separacion, type ClaseTerreno, type Disco, type Pieza, type Punto } from './geometria'
import { conClaves, cumplen, hoy } from './requisitos'
import { ofrecer, pegaAcaba, tirarTirada, usableDe, usables, usablesDe, vetoUso, type Tanda } from './usos'
import { calcularDisparo, sinRepetir, type Asalto, type AsaltoDisparo, type AsaltoLucha } from './asalto'

export type Fase = 'despliegue' | 'iniciativa' | 'gambitos' | 'tiroteo' | 'puntuacion' | 'fin'
export type Operacion = 'critica' | 'tactica' | 'bajas'

export interface EfectoVivo { id: string; nombre: string; lpa?: number; /** Pulgadas de Movimiento */ mov?: number; /** Acciones que no puede hacer */ veta?: string[]; /** Activaciones de su bando que tiene que esperar */ espera?: number; /** Quién lo puso: bando y agente */ l?: Lado; por?: string; /** ahora = al cerrarse la activación en curso; propia = hasta el inicio de su siguiente activación */ caduca: 'ahora' | 'ataque' | 'activacion' | 'punto' | 'partida' | 'propia' | 'dueno' }
/** Regla que espera una decisión: la usa su dueño o la deja pasar */
export interface Oferta { lado: Lado; id: string; k: number; unidad?: string; contra?: string; /** Daño de un éxito que le quedaba por resolver al caer */ golpe?: number; /** Lo que estaba a punto de ocurrir */ luego?: Suceso[] }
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
  /** Lo que lleva hecho en ese punto de inflexión */
  hoy?: { punto: number; activado?: boolean; movido?: boolean; /** Veces que le han disparado */ tiros?: number; /** Ya ha sufrido daño en un ataque */ dolido?: boolean; /** Ya ha disparado o combatido */ ataco?: boolean; /** Acciones de todo el punto */ hechas?: string[]; mato?: boolean; /** Cayó sin haberse activado */ cayoListo?: boolean }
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
  /** A quién o qué marcador se eligió con cada regla en vigor */
  elegidos?: Record<string, string>
  /** Puntos propios del equipo: fe, comunión, demolición… */
  puntos?: Record<string, number>
  /** Dados que tiene reservados para cambiar otros */
  destino?: number[]
}
export interface Objetivo extends Punto { id: string; portador: string | null; marca: Lado | null; control: Lado | null; /** Bando que lo controla en caso de empate */ firme?: Lado }
export interface Marcador extends Punto { id: string; tipo: string; lado: Lado; /** Salta cuando alguien lo tiene cerca */ mina?: boolean; /** Activaciones que le quedan (humo) */ dura?: number; /** Se retira en la siguiente preparación, o cuando quien lo puso se activa o cae */ hasta?: 'punto' | 'dueno' | 'cae'; por?: string; /** Puntos que acumula, que son también su alcance en pulgadas (Indukzión) */ puntos?: number }
export interface Activa { unidad: string; pa: number; hechas: string[]; movido: number; reaccion: boolean; /** Armas con las que ya ha disparado */ armas?: string[]; /** Enemigo al que ha marcado: si dispara, tiene que ser a él */ atado?: string; /** Último al que ha disparado */ tiro?: string; /** Orden que tenía antes de activarse */ antes?: Orden; /** Va detrás de otro por una activación en grupo: no arrastra a un tercero */ detras?: boolean; /** Ardides y objetos gastados en ella */ usos?: string[]; /** Acciones de más al reaccionar */ extra?: number; /** Acciones que una regla rival le ha impedido */ veta?: string[]; /** Si reacciona gracias a una regla, lo único que puede hacer */ solo?: string[]; /** Ha incapacitado a alguien en esta activación */ mato?: boolean; /** Actividad gratis que da una regla, con la que había en curso */ libre?: Libre & { nombre: string; previa: Activa | null; /** Ya había caído: actúa antes de retirarse */ cae?: boolean } }
/** Último desplazamiento, para dibujar su vector y animarlo igual en las dos pantallas. */
export interface Rastro { unidad: string; accion: string; ruta: Punto[] }
export type Ultimo = { atacante: string; criticos?: string[]; lesiona?: string[] } & ({ tipo: 'disparo'; arma: string } | { tipo: 'lucha'; armas: [string, string] })
export interface Entrada { n: number; punto: number; lado: Lado | null; tipo: string; texto: string }

/** Niveles de la IA. Todos juegan con las mismas reglas, dados e información pública. */
export type Nivel = 'recluta' | 'veterano' | 'tactico' | 'elite' | 'leyenda'
export interface Partida {
  /** Versión del formato; ver versiones.ts */
  schemaVersion: number
  id: string
  creada: string
  nombre: string
  /** tablero = posiciones y línea de visión en pantalla; mesa = todo se mide sobre la mesa física */
  modo: 'tablero' | 'mesa'
  instruccion?: boolean
  /** Cómo se decide un objetivo: por número de miniaturas (manual físico). Las batallas antiguas no lo llevan y siguen con la suma de LPA */
  control?: 'miniaturas'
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
  /** El ataque que acaba de terminar, para las reglas que miran cómo fue */
  ultimo?: Ultimo | null
  /** Tirada de iniciativa pendiente de decidir */
  tirada: [number, number] | null
  /** Crece con cada cambio: sirve para detectar versiones atrasadas */
  rev: number
  registro: Entrada[]
  ofertas?: Oferta[]
  tanda?: Tanda | null
  /** Quien se activa a continuación por una regla, antes que el rival */
  siguiente?: { lado: Lado; unidad: string; ya?: boolean; /** Cualquiera con estas claves, y no se puede dejar pasar */ claves?: string[] } | null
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
/** De los listos, los que pueden activarse ya: una regla rival puede retener a alguno mientras quede otro. */
export const activables = (p: Partida, l: Lado) => { const todas = listas(p, l), cerrado = todas.some((u) => u.reserva) && !!entradas(p, l).motivo, dentro = cerrado ? todas.filter((u) => !u.reserva) : todas, xs = dentro.length ? dentro : todas, libres = xs.filter((u) => !u.efectos.some((e) => e.espera || e.id === 'vetado')); return libres.length ? libres : xs }
export const lesionado = (p: Partida, u: Unidad) => u.heridas < agenteDe(p, u).heridas / 2
/** Lesión que penaliza: las Campanas de la plaga la anulan. */
export const penaliza = (p: Partida, u: Unidad, que: 'movimiento' | 'armas' = 'armas') => lesionado(p, u) && !p.bandos[u.lado].equipo.includes('campanas') && !rasgo(p, u, `ignora-${que}`)
export function lpaDe(p: Partida, u: Unidad) {
  const fs = fuentesDe(p, u), ignora = conRasgo(p, u, fs, 'ignora-lpa'), sinMas = enAura(p, u, 'sinLpa')
  // Una nube de gas le quita 1 LPA a cualquiera mientras esté cerca, también a los suyos.
  const d = disco(p, u), gas = !!d && !ignora && p.marcadores.some((m) => m.tipo === 'gas' && Math.hypot(m.x - d.x, m.y - d.y) - d.r <= 3)
  const suma = (gas ? -1 : 0) + u.efectos.reduce((s, e) => s + ((e.lpa ?? 0) < 0 && ignora ? 0 : (e.lpa ?? 0) > 0 && sinMas ? 0 : (e.lpa ?? 0)), 0)
  return Math.max(0, agenteDe(p, u).lpa + Math.max(-1, Math.min(1, suma + fs.reduce((s, h) => s + ((h.lpa ?? 0) > 0 && sinMas ? 0 : (h.lpa ?? 0) < 0 && ignora && h.id.endsWith('!') ? 0 : (h.lpa ?? 0)), 0))))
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
export const penalizaImpactar = (p: Partida, u: Unidad) => penaliza(p, u) || contagiado(p, u) || enAura(p, u, 'impactar')
/** Dentro del alcance de un marcador de Indukzión: impacta 1 peor y mueve 2" menos, y se suma a estar lesionado. */
export const enOnda = (p: Partida, u: Unidad) => p.marcadores.some((m) => { const d = m.puntos ? disco(p, u) : null; return !!d && Math.hypot(d.x - m.x, d.y - m.y) - d.r <= m.puntos! })
/** Cuánto empeora el Impactar de todas sus armas ahora mismo */
export const peorImpactar = (p: Partida, u: Unidad) => Number(penalizaImpactar(p, u)) + Number(enOnda(p, u))
export const movDe = (p: Partida, u: Unidad) => { const fijo = rasgo(p, u, 'ignora-movimiento'), ef = u.efectos.reduce((s, e) => s + (e.mov ?? 0), 0); return Math.max(2, agenteDe(p, u).mov + fuentesDe(p, u).reduce((s, f) => s + (fijo && (f.mov ?? 0) < 0 && f.id.endsWith('!') ? 0 : (f.mov ?? 0)), 0) + (fijo ? Math.max(0, ef) : ef) - (penaliza(p, u, 'movimiento') ? 2 : 0) - (fijo ? 0 : (contagiado(p, u) ? 2 : 0) + (enOnda(p, u) ? 2 : 0))) }
export const disco = (p: Partida, u: Unidad): Disco | null => (u.pos ? { ...u.pos, r: radioPeana(agenteDe(p, u).peana) } : null)
export const efectosDe = (x: { efecto?: Efecto; efectos?: Efecto[] }): Efecto[] => [...(x.efecto ? [x.efecto] : []), ...(x.efectos ?? [])]
type Fuente = { id: string; nombre: string } & Vigente
/** Un ardid sin uso propio, o que se gasta como gambito para todos, vale hasta acabar el punto. */
export const paraTodos = (x: Usable & { fase?: string }) => !x.uso || ((x.fase === 'estrategia' || x.uso.en === 'gambito') && !x.uso.tanda && !x.uso.haz?.some((h) => h.pone))
/** Todo lo que ahora mismo puede mejorar a ese agente: gambitos, ardides en juego, equipo, reglas y habilidades. */
const congeladas = new WeakMap<Partida, Map<Unidad, Fuente[]>>()
/** Promete que esa partida ya no cambia: lo que vale para cada agente se guarda en memoria. */
export const congelada = (p: Partida) => congeladas.has(p)
export const congelar = (p: Partida) => { if (!congeladas.has(p)) congeladas.set(p, new Map()) }
export function fuentesDe(p: Partida, u: Unidad): Fuente[] {
  const guardado = congeladas.get(p), ya = guardado?.get(u)
  if (ya) return ya
  // Hay condiciones que preguntan por la LPA o el control, y estos por las reglas en vigor: al volver, no se miran condiciones.
  if (mirando.has(u.id)) return reglasDe(p, u, true).filter((h) => !h.uso || h.uso.fijo).map((h) => ({ ...h, id: h.nombre }))
  mirando.add(u.id)
  try { const xs = fuentes(p, u); if (guardado && mirando.size === 1) guardado.set(u, xs); return xs } finally { mirando.delete(u.id) }
}
const mirando = new Set<string>()
function fuentes(p: Partida, u: Unidad): Fuente[] {
  const b = p.bandos[u.lado], e = p.equipos[u.lado], a = agenteDe(p, u), en = (id: string) => u.efectos.some((x) => x.id === `a:${id}`) || !!p.asalto?.usos?.includes(`${u.id}|${id}`)
  const vale = (x: Fuente) => conClaves(a, x.claves) && (!x.si || cumplen(p, u, null, x.si))
  return [
    ...(e.gambitos?.opciones.filter((g) => (b.gambitos.includes(g.id) || u.efectos.some((x) => x.id === `g-${g.id}`)) && vale(g)) ?? []),
    ...e.ardides.filter((x) => ((b.ardides.includes(x.id) && (paraTodos(x) || !!x.uso?.todos)) || (!!x.uso?.todos && x.uso.dura === 'partida' && !!b.usosEquipo[`uso:${x.id}`]) || en(x.id)) && vale(x)),
    ...objetosDisponibles(e).filter((o) => b.equipo.includes(o.id) && (!o.uso || !!o.uso.fijo || en(o.id) || (paraTodos(o) && !!b.usosEquipo[`uso:${o.id}:${p.punto}`])) && vale(o)),
    ...reglasDe(p, u).filter((h) => !h.uso || h.uso.fijo || (!!h.usos2 && !h.uso.haz) || en(idRegla(h, a))).map((h) => ({ ...h, id: h.uso ? idRegla(h, a) : h.nombre })),
    ...reglasDe(p, u).flatMap((h) => (h.base && vale({ ...h.base, id: '', nombre: '' }) ? [{ ...h.base, id: `${idRegla(h, a)}°`, nombre: h.nombre }] : [])),
    ...marcasDe(e).filter((m) => (m.todos || m.agente === u.agente) && !en(m.id) && vale(m)),
    ...deEfectos(p, u, a), ...irradiado(p, u),
  ]
}
export const slugDe = (s: string) => normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Identificador de una regla o habilidad con uso propio. Las de un agente llevan delante el suyo. */
export const idRegla = (h: { nombre: string }, a: Agente | null) => `${a?.habilidades.includes(h as Habilidad) || a?.acciones.includes(h as never) ? a.id : 'equipo'}/${slugDe(h.nombre)}`
type Definida = Vigente & { nombre: string }
const conMarcas = new WeakMap<Equipo, (Fuente & { todos: boolean; agente?: string })[]>()
/** Reglas y acciones que mejoran los ataques contra quien esté marcado: sus propias condiciones miran si lo está. */
function marcasDe(e: Equipo) {
  let xs = conMarcas.get(e)
  if (!xs) conMarcas.set(e, (xs = [...e.reglas.map((h) => ({ h, a: null, accion: false })), ...e.agentes.flatMap((a) => [...a.habilidades.map((h) => ({ h, a, accion: false })), ...a.acciones.map((h) => ({ h, a, accion: true }))])]
    .filter(({ h, accion }) => (h.efecto || h.efectos) && (h.uso?.todos || (accion && h.uso?.elige?.que === 'enemigo'))).map(({ h, a }) => ({ ...h, id: idRegla(h, a), todos: !!h.uso?.todos, agente: a?.id }))))
  return xs
}
const indices = new WeakMap<Equipo, Map<string, Definida>>()
/** Todo lo que se puede poner sobre alguien, por su identificador. */
export function indice(e: Equipo) {
  let m = indices.get(e)
  if (!m) { m = new Map(); indices.set(e, m); for (const x of [...e.ardides, ...e.equipo]) m.set(x.id, x); for (const h of e.reglas) m.set(idRegla(h, null), h); for (const a of e.agentes) for (const h of [...a.habilidades, ...a.acciones]) m.set(idRegla(h, a), h) }
  return m
}
/** Lo que le han puesto encima: acciones y reglas de los suyos, y marcas del rival. */
function deEfectos(p: Partida, u: Unidad, a: Agente): Fuente[] {
  const xs: Fuente[] = []
  for (const x of u.efectos) {
    if (!x.id.startsWith('a:')) continue
    const id = x.id.slice(2), l = x.l ?? u.lado, d = indice(p.equipos[l]).get(id)
    if (!d) continue
    if (l !== u.lado) { if (d.sufre) xs.push({ ...d.sufre, id: `${id}!`, nombre: d.nombre }) }
    else if (id.includes('/') && !reglasDe(p, u).some((h) => h === d) && (!d.si || cumplen(p, u, null, d.si)) && conClaves(a, d.claves)) xs.push({ ...d, id })
  }
  return xs
}
interface Irradia { d: Definida; id: string; vale: (p: Partida, o: Unidad) => boolean }
const cercas = (d: Vigente): Cerca[] => [d.cerca ?? []].flat()
const focos = new WeakMap<Equipo, Irradia[]>()
/** Lo del equipo que afecta a quien esté cerca de quien lo tiene. */
function focosDe(e: Equipo): Irradia[] {
  let xs = focos.get(e)
  if (xs) return xs
  const hay = (d: Vigente) => !!d.cerca || !!d.aura?.sufre, puesto = (id: string) => (_p: Partida, o: Unidad) => o.efectos.some((x) => x.id === `a:${id}` && (x.l ?? o.lado) === o.lado)
  xs = [
    ...e.ardides.filter(hay).map((d) => ({ d, id: d.id, vale: (p: Partida, o: Unidad) => (p.bandos[o.lado].ardides.includes(d.id) && paraTodos(d)) || puesto(d.id)(p, o) })),
    ...e.equipo.filter(hay).map((d) => ({ d, id: d.id, vale: (p: Partida, o: Unidad) => p.bandos[o.lado].equipo.includes(d.id) && (!d.uso || puesto(d.id)(p, o)) })),
    ...e.reglas.filter(hay).map((d) => ({ d, id: idRegla(d, null), vale: d.uso && !d.uso.fijo ? puesto(idRegla(d, null)) : () => true })),
    ...e.agentes.flatMap((a) => [...a.habilidades, ...a.acciones].filter(hay).map((d) => ({ d, id: idRegla(d, a), vale: (p: Partida, o: Unidad) => (a.habilidades.includes(d as Habilidad) && (!d.uso || !!d.uso.fijo) ? o.agente === a.id : puesto(idRegla(d, a))(p, o)) }))),
  ]
  for (const [h, a] of [...e.reglas.map((h) => [h, null] as const), ...e.agentes.flatMap((a) => a.habilidades.map((h) => [h, a] as const))]) if (h.base && hay(h.base)) xs.push({ d: { ...h.base, nombre: h.nombre }, id: `${idRegla(h, a)}°`, vale: (_p, o) => !a || o.agente === a.id })
  focos.set(e, xs)
  return xs
}
function irradiado(p: Partida, u: Unidad): Fuente[] {
  const mios = focosDe(p.equipos[u.lado]), suyos = focosDe(p.equipos[otro(u.lado)])
  if ((!mios.length && !suyos.length) || p.modo === 'mesa') return []
  const d = disco(p, u), a = agenteDe(p, u), xs: Fuente[] = []
  if (!d) return xs
  const junto = (l: Lado, f: Irradia, r0: number, yo: boolean, ve?: boolean) => vivas(p, l).some((o) => { const r = l === u.lado ? r0 : alcanceAura(p, o, f.d.aura!); if (o.id === u.id) return yo && f.vale(p, o) && conClaves(agenteDe(p, o), f.d.claves); const e = o.pos && { ...o.pos, r: radioPeana(agenteDe(p, o).peana) }; return !!e && separacion(d, e) <= r && f.vale(p, o) && conClaves(agenteDe(p, o), f.d.claves) && (!f.d.si || cumplen(p, o, null, f.d.si)) && (!ve || veA(p, o, u)) })
  for (const f of mios) for (const c of cercas(f.d)) {
    if (!conClaves(a, c.claves) || (c.si && !cumplen(p, u, null, c.si)) || (c.da.si && !cumplen(p, u, null, c.da.si))) continue
    const va = c.marca ? p.marcadores.some((m) => m.tipo === c.marca && m.lado === u.lado && Math.hypot(m.x - d.x, m.y - d.y) + (c.entero ? d.r : -d.r) <= c.radio) : c.siempre ? p.unidades.some((o) => o.lado === u.lado && f.vale(p, o)) && (!f.d.si || cumplen(p, u, null, f.d.si)) : junto(u.lado, f, c.radio, !!c.yo, c.ve)
    if (va) xs.push({ ...c.da, id: `${f.id}~`, nombre: f.d.nombre })
  }
  for (const f of suyos) { const x = f.d.aura; if (!x?.sufre || !conClaves(a, x.sufre.claves)) continue; if (x.marca ? p.marcadores.some((m) => m.tipo === x.marca && m.lado !== u.lado && Math.hypot(m.x - d.x, m.y - d.y) - d.r <= x.radio) : junto(otro(u.lado), f, x.radio, false)) xs.push({ ...x.sufre, id: `${f.id}!`, nombre: f.d.nombre }) }
  return xs
}
const alcanceAura = (p: Partida, o: Unidad, x: NonNullable<Vigente['aura']>) => { const k = x.radios && Object.keys(x.radios).find((c) => conClaves(agenteDe(p, o), [c])); return k ? x.radios![k] : x.radio }
/** Línea de visión simple entre dos agentes, sin contar reglas especiales. */
const veA = (p: Partida, a: Unidad, b: Unidad) => { const m = a.pos!, n = b.pos!; return !p.terreno.some((z) => clases[z.tipo]?.tapa && cruzaPieza(m, n, z)) }
const conRasgo = (p: Partida, u: Unidad, fs: Fuente[], r: Rasgo) => !!(p.activa?.unidad === u.id && (p.activa.libre?.rasgos?.includes(r) || (p.activa.libre?.salta && ['vuela', 'atraviesa-terreno', 'atraviesa-enemigos'].includes(r)))) || fs.some((f) => f.rasgos?.includes(r))
/** Si alguna regla en vigor le da esa excepción. */
export const rasgo = (p: Partida, u: Unidad, r: Rasgo) => conRasgo(p, u, fuentesDe(p, u), r)
const conAuras = new WeakMap<Equipo, boolean>()
const tieneAuras = (e: Equipo) => { if (!conAuras.has(e)) conAuras.set(e, [...e.ardides, ...e.equipo, ...e.reglas, ...(e.gambitos?.opciones ?? []), ...e.agentes.flatMap((a) => [...a.habilidades, ...a.acciones])].some((x) => x.aura)); return conAuras.get(e)! }
const aurasMarca = new WeakMap<Equipo, NonNullable<Vigente['aura']>[]>()
/** Auras con centro en un marcador: valen mientras siga en la mesa. */
const deMarca = (e: Equipo) => { let xs = aurasMarca.get(e); if (!xs) aurasMarca.set(e, (xs = [...e.reglas, ...e.agentes.flatMap((a) => [...a.habilidades, ...a.acciones])].flatMap((x) => (x.aura?.marca ? [x.aura] : [])))); return xs }
/** Efectos del comando rival sobre quien esté cerca de los suyos, o de un marcador suyo. */
export function enAura(p: Partida, u: Unidad, que: 'impactar' | 'control' | 'sinLpa' | 'sinRepetir' | 'menosDados' | 'veneno'): boolean {
  const l = otro(u.lado), d = tieneAuras(p.equipos[l]) && p.modo === 'tablero' ? disco(p, u) : null
  if (d && deMarca(p.equipos[l]).some((x) => x[que] && p.marcadores.some((m) => m.tipo === x.marca && m.lado === l && Math.hypot(m.x - d.x, m.y - d.y) - d.r <= x.radio))) return true
  return !!d && emisores(p, l).some(({ e, o, fs }) => fs.some((f) => f.aura![que] && (f.aura!.marca ? p.marcadores.some((m) => m.tipo === f.aura!.marca && m.lado === l && Math.hypot(m.x - d.x, m.y - d.y) - d.r <= f.aura!.radio) : separacion(d, o) <= alcanceAura(p, e, f.aura!))))
}
const conEmisores = new WeakMap<Partida, [Emisor[] | null, Emisor[] | null]>()
interface Emisor { e: Unidad; o: Disco; fs: Fuente[] }
/** Quiénes irradian algo ahora mismo. */
function emisores(p: Partida, l: Lado): Emisor[] {
  const fijo = congeladas.has(p) && !mirando.size, ya = fijo ? conEmisores.get(p)?.[l] : null
  if (ya) return ya
  const xs = vivas(p, l).flatMap((e) => { const o = disco(p, e), fs = o ? fuentesDe(p, e).filter((f) => f.aura) : []; return o && fs.length ? [{ e, o, fs }] : [] })
  if (fijo) { const q = conEmisores.get(p) ?? [null, null]; q[l] = xs; conEmisores.set(p, q) }
  return xs
}
const prueba = (patron: string | undefined, w: Arma) => !patron || (patron.includes('\\[') && new RegExp(patron, 'i').test(normal(`${w.nombre} [${w.reglas.join(', ')}]`))) || new RegExp(patron, 'i').test(normal(w.nombre)) || new RegExp(patron, 'i').test(w.nombre)
export const sirveA = (f: Efecto, w: Arma) => (!f.tipo || f.tipo === w.tipo) && prueba(f.arma, w)
/** Silenciosa de serie o porque se la da ahora mismo una regla sin condiciones. */
export const esSilenciosa = (p: Partida, u: Unidad, w: Arma) => w.reglas.some((r) => /^silenciosa/.test(normal(r))) || fuentesDe(p, u).some((x) => efectosDe(x).some((f) => f.en === 'disparar' && !f.condicion && cumplen(p, u, null, f.si) && f.reglas?.some((r) => /^silenciosa/.test(normal(r))) && sirveA(f, w)))
/** Habilidades propias y reglas de equipo que valen para ese agente. */
export const reglasDe = (p: Partida, u: Unidad, soloFijas = false): Habilidad[] => {
  const a = agenteDe(p, u)
  return [...p.equipos[u.lado].reglas.filter((r) => conClaves(a, r.claves)), ...a.habilidades].filter((r) => (!r.desde || p.punto >= r.desde) && (!r.si || (!soloFijas && cumplen(p, u, null, r.si))))
}
export const doblesDe = (p: Partida, u: Unidad): Doble[] => fuentesDe(p, u).flatMap((h) => (h.doble ? [h.doble] : []))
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
  if (p.activa?.libre) return 0
  const a = p.activa, id = a?.unidad === u.id ? a.armas?.[0] : undefined, primera = id && armasDe(p, u).find((x) => x.id === id)
  return Math.max(0, (primera ? 1 + segundoDisparo(p, u, primera, w, a!.movido > 0).pa : 1) - rebajaDe(p, u, 'disparar'))
}
/** PA de menos (o de más, si es negativo) en esa acción. */
const rebajaDe = (p: Partida, u: Unidad, id: string) => { const xs = fuentesDe(p, u).map((f) => f.rebaja?.[id] ?? 0); return Math.max(0, ...xs) + Math.min(0, ...xs) }
/** PA que cuesta Combatir ahora. */
export const paCombate = (p: Partida, u: Unidad) => (p.activa?.libre ? 0 : Math.max(0, 1 - (rasgoGratis(p, u, 'combatir') ? 1 : 0) - rebajaDe(p, u, 'combatir')))
/** Una de las dos veces sale gratis: la segunda, que es cuando se nota */
const rasgoGratis = (p: Partida, u: Unidad, id: string) => p.activa?.unidad === u.id && p.activa.hechas.includes(id) && fuentesDe(p, u).some((f) => f.rebaja?.[`segundo-${id}`])
/** PA de una acción de la ficha. */
export const costeUnica = (p: Partida, u: Unidad, c: { nombre: string; pa: number }) => (p.activa?.libre ? 0 : Math.max(0, c.pa - rebajaDe(p, u, normal(c.nombre))))
export const tieneRegla = (p: Partida, l: Lado, patron: RegExp) => p.equipos[l].reglas.some((r) => patron.test(normal(r.nombre)))

/** null = en mesa física la app no lo sabe. */
export function enemigosEncima(p: Partida, u: Unidad): Unidad[] | null {
  const d = disco(p, u)
  if (p.modo === 'mesa' || !d) return null
  return vivas(p, otro(u.lado)).filter((e) => { const o = disco(p, e); return o && enControl(d, o, p.terreno, clases) })
}

/** Con esto contraataca quien no lleva nada: ningún dado. */
const SIN_ARMAS: Arma = { id: 'sin-armas', nombre: 'Sin armas', tipo: 'cuerpo', ataques: 0, impactar: 6, dano: [0, 0], reglas: [] }
export function armasDe(p: Partida, u: Unidad): Arma[] {
  const a = agenteDe(p, u), b = p.bandos[u.lado]
  const op = a.opciones?.find((o) => o.id === u.opcion)
  const todasSuyas = !op || (u.efectos.length > 0 && rasgo(p, u, 'todas-las-armas')), propias = todasSuyas ? a.armas : a.armas.filter((x) => op!.armas.includes(x.id))
  const objetos = objetosDisponibles(p.equipos[u.lado]).filter((o) => b.equipo.includes(o.id) && o.armas && conClaves(a, o.claves))
  const extra = objetos.flatMap((o) => (o.usos && (b.usosEquipo[o.id] ?? 0) >= o.usos ? [] : o.armas!))
  const deOficio = (universal.objetos as unknown as Objeto[]).flatMap((o) => o.armas ?? []).filter((w, i, xs) => xs.findIndex((x) => x.id === w.id) === i && !extra.some((x) => x.id === w.id) && ['frag', 'perforante'].some((t) => normal(w.nombre) === `granada ${t}` && granadero(p, u, t)))
  // Con las cadenas, el arma de combate vale como arma corta a distancia.
  if (rasgo(p, u, 'cuerpo-a-tiro')) extra.push(...propias.filter((w) => w.tipo === 'cuerpo' && !/^(punos|cabezazo)/.test(normal(w.nombre))).map((w) => ({ ...w, id: `${w.id}@tiro`, tipo: 'distancia' as const, reglas: [...w.reglas.filter((r) => !/^brutal/.test(normal(r))), 'Alcance 2"'] })))
  const todas = [...propias, ...deOficio, ...reglasDe(p, u).flatMap((h) => h.armas ?? []), ...extra]
  return todas.some((w) => w.tipo === 'cuerpo') ? todas : [...todas, SIN_ARMAS]
}
const cuentaPunto = (p: Partida, w: Arma) => `arma:${w.limite?.grupo ?? w.id}:${p.punto}`, cuentaBatalla = (w: Arma) => `arma:${w.id}`
/** El comando ya ha gastado los usos de esa arma en este punto o en la batalla. */
export function agotada(p: Partida, u: Unidad, w: Arma): boolean {
  const l = w.limite, usos = p.bandos[u.lado].usosEquipo
  // Desde una posición oculta solo sale el primer disparo de la batalla.
  if (w.reglas.some((r) => normal(r) === 'posicion oculta') && agenteDe(p, u).armas.some((x) => x.tipo === 'distancia' && u.usos[x.id])) return true
  return !!l && ((!!l.porPunto && (usos[cuentaPunto(p, w)] ?? 0) >= l.porPunto) || (!!l.porBatalla && (usos[cuentaBatalla(w)] ?? 0) >= l.porBatalla))
}
/** Suceso de activar, con la tirada de veneno si el rival la pide. */
export const activar = (p: Partida, u: Unidad, orden: Orden, azar: () => number = Math.random): Suceso => ({ t: 'activar', unidad: u.id, orden, ...(u.fichas.veneno && (p.equipos[otro(u.lado)].reglas.some((r) => r.veneno) || enAura(p, u, 'veneno')) ? { veneno: 1 + Math.floor(azar() * 3) } : {}), ...quemaDe(p, u, azar) })
/** Fichas del rival que arden al activarse quien las lleva. */
const quemaDe = (p: Partida, u: Unidad, azar: () => number) => { const q = (p.equipos[otro(u.lado)].fichas ?? []).filter((f) => f.quema && u.fichas[f.id]); return q.length ? { quema: q.reduce((s, f) => s + Array.from({ length: u.fichas[f.id] }, () => tirarTirada(f.quema!, azar)).reduce((a, b) => a + b, 0), 0) } : {} }

/** Las granadas que un Granadero lanza sin gastar equipo son las que nombra su regla. */
export const granadero = (p: Partida, u: Unidad, tipo: string) => agenteDe(p, u).habilidades.some((h) => /^granadero/.test(normal(h.nombre)) && normal(h.texto).includes(tipo))
/** De dónde sale una granada especial: del equipo elegido (con sus usos) o de la regla Equipo adaptable. */
export function fuenteGranada(p: Partida, u: Unidad, tipo: 'humo' | 'aturdidora'): { objeto?: string; clave?: string } | null {
  const b = p.bandos[u.lado], clave = `adaptable-${tipo}`
  if (agenteDe(p, u).habilidades.some((h) => /^equipo adaptable|^kachivachez/.test(normal(h.nombre))) && !b.ardides.includes(clave)) return { clave }
  if (granadero(p, u, tipo)) return {}
  const propia = tipo === 'humo' ? 'u-granadas-humo' : 'u-granadas-aturdidoras'
  if (b.equipo.includes(propia) && (b.usosEquipo[propia] ?? 0) < 2) return { objeto: propia }
  // Algunos equipos traen las suyas: tantas de esa clase, o a repartir entre las dos.
  for (const o of p.equipos[u.lado].equipo) { const g = b.equipo.includes(o.id) ? o.granadas : undefined, k = g?.aElegir ? `${o.id}:especial` : `${o.id}:${tipo}`, n = g?.aElegir ?? g?.[tipo] ?? 0; if ((b.usosEquipo[k] ?? 0) < n) return { objeto: k } }
  // La opción mixta trae una de cada: se cuenta por separado.
  if (b.equipo.includes('u-granadas-mixtas') && !b.usosEquipo[`u-granadas-mixtas:${tipo}`]) return { objeto: `u-granadas-mixtas:${tipo}` }
  return null
}

export type Objeto = Equipo['equipo'][number] & { marcador?: string; terreno?: string }
export const objetosDisponibles = (e: Equipo): Objeto[] => [...e.equipo, ...(universal.objetos as unknown as Objeto[])]
export const maximoObjetos = universal.maximo

/** LPA de más en un marcador elegido con alguna regla. */
/** Interferencias: si un rival que disputa el marcador elegido está cerca de los suyos, ese bando suma 1 menos. */
const interferido = (p: Partida, l: Lado, id: string) => Object.entries(p.bandos[otro(l)].elegidos ?? {}).some(([k, v]) => v === id && [...p.equipos[otro(l)].ardides, ...p.equipos[otro(l)].equipo].find((a) => a.id === k)?.uso?.haz?.some((h) => h.interfiere && vivas(p, l).some((u) => { const d = disco(p, u), o = p.objetivos.find((q) => q.id === id)!; return !!d && distancia(d, o) - d.r - 0.79 <= 1 && vivas(p, otro(l)).some((e) => { const q = disco(p, e); return q && separacion(q, d) <= h.interfiere! }) })))
const bonoControl = (p: Partida, l: Lado, id: string) => Object.entries(p.bandos[l].elegidos ?? {}).reduce((s, [k, v]) => s + (v !== id ? 0 : (p.equipos[l].ardides.find((a) => a.id === k)?.uso?.haz?.reduce((n, h) => n + (h.controla ?? 0), 0) ?? 0)), 0)
export function controlDe(p: Partida, o: Objetivo): Lado | null {
  if (o.control !== null || p.modo === 'mesa') return o.control
  if (o.portador) return unidad(p, o.portador)?.lado ?? null
  const suma = [0, 0], menos = [0, 0], cerca = [0, 0], minis = [0, 0]
  for (const u of p.unidades) {
    const d = !u.caida && disco(p, u)
    if (d && distancia(d, o) - d.r - 0.79 <= 1) { minis[u.lado]++; if (enAura(p, u, 'control')) menos[u.lado] = 1; suma[u.lado] += Math.max(rasgo(p, u, 'firme') ? 3 : 0, lpaDe(p, u)) + fuentesDe(p, u).reduce((s, h) => { if (h.control && h.id.endsWith('~')) { cerca[u.lado] = Math.max(cerca[u.lado], h.control); return s } return s + (h.control ?? (/portador del icono|icon bearer/.test(normal(h.nombre)) ? 1 : 0)) }, 0) }
  }
  // Manual físico, página 34: controla quien tiene más miniaturas disputándolo. El manual no dice qué pasa si empatan: decide la LPA, como en el reglamento.
  if (p.control === 'miniaturas' && minis[0] !== minis[1]) return minis[0] > minis[1] ? 0 : 1
  for (const l of [0, 1] as Lado[]) { suma[l] = Math.max(0, suma[l] + (suma[l] > 0 ? cerca[l] : 0) - menos[l] - (suma[l] && interferido(p, l, o.id) ? 1 : 0)) + (suma[l] ? bonoControl(p, l, o.id) : 0) }
  // Los nodos propios controlan solos lo que nadie dispute.
  if (!suma[0] && !suma[1]) { const de = ([0, 1] as Lado[]).filter((l) => p.marcadores.some((m) => m.tipo === 'nodo' && m.lado === l && distancia(m, o) - 0.79 <= 1)); if (de.length === 1) return de[0] }
  // Quien ha jurado no ceder terreno gana los empates en ese marcador.
  if (suma[0] === suma[1] && suma[0] && o.firme !== undefined) return o.firme
  return suma[0] === suma[1] ? null : suma[0] > suma[1] ? 0 : 1
}

/** Sigue en pie de prestado: para el rival ya cuenta como baja. */
export const daPorCaido = (p: Partida, u: Unidad) => { const f = p.equipos[u.lado].reglas.find((h) => h.salva?.ficha)?.salva!.ficha; return !!f && !!u.fichas[f] }
/** Grado de bajas 0-5: bajas necesarias = redondeo de (tamaño inicial × grado / 5). */
export const umbralesBajas = (inicial: number) => [1, 2, 3, 4, 5].map((g) => Math.max(1, Math.round((inicial * g) / 5)))
export function gradoBajas(p: Partida, l: Lado) {
  const rival = otro(l)
  const bajas = p.unidades.filter((u) => u.lado === rival && (u.caida || daPorCaido(p, u)) && !agenteDe(p, u).prescindible).length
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

/** PA que puede gastar quien está activo. */
export const limitePA = (p: Partida) => (p.activa?.libre ? 0 : p.activa?.reaccion ? 1 + (p.activa.extra ?? 0) : p.activa ? paDe(p, unidad(p, p.activa.unidad)) : 0)
/** PA de una acción básica para ese agente. */
export const costeBasica = (p: Partida, u: Unidad, id: string): number => (p.activa?.libre && p.activa.unidad === u.id ? 0 : id === 'combatir' ? paCombate(p, u) : Math.max(0, (fuentesDe(p, u).find((h) => h.cuesta?.[id] !== undefined)?.cuesta![id] ?? basicas.find((b) => b.id === id)?.pa ?? 1) - rebajaDe(p, u, id) - (rasgoGratis(p, u, id) ? 1 : 0)))
export function puede(p: Partida, id: string, coste?: number, como?: string): Permiso {
  const a = p.activa
  if (!a) return no('Activa primero a un agente')
  const pa = coste ?? costeBasica(p, unidad(p, a.unidad), id)
  const u = unidad(p, a.unidad), tipo = como ?? id
  const encima = enemigosEncima(p, u), hay = (x: string) => a.hechas.includes(x)
  const limite = limitePA(p), libre0 = a.libre, puedeSi = (r: Rasgo) => rasgo(p, u, r)
  if (libre0 && !libre0.acciones.includes(tipo) && !libre0.acciones.includes(id)) return no(`Con ${libre0.nombre} no puede hacer eso`)
  if (libre0 && a.hechas.length >= (libre0.n ?? 1)) return no('Ya ha hecho su acción gratis')
  if (libre0?.nueva && hoy(p, u).hechas?.includes(tipo)) return no('Tiene que ser algo que no haya hecho en este punto')
  if (libre0?.distintas && a.hechas.includes(tipo)) return no('Esa ya la ha hecho')
  if (a.solo && !a.solo.includes(tipo)) return no('En esta reacción no puede')
  if (a.veta?.includes(tipo) || u.efectos.some((e) => e.veta?.includes(tipo) && !(libre0 && e.nombre === libre0.nombre))) return no('Una regla rival se lo impide')
  if (basicas.some((x) => x.id === id) && fuentesDe(p, u).some((h) => h.veta?.includes(id))) return no('No la tiene este agente')
  if (a.reaccion && pa > 1) return no('Al reaccionar solo caben acciones de 1 PA')
  if (!libre0 && a.pa + pa > limite) return no(a.reaccion ? 'Al reaccionar solo hay una acción de 1 PA' : `No le quedan PA (${limite - a.pa} de ${limite})`)
  if (a.reaccion && id === 'guardia') return no('No puede ponerse en guardia al reaccionar')
  const veces = libre0 ? 0 : a.hechas.filter((x) => x === tipo).length
  if (veces) {
    const otra = tipo === 'disparar' ? 'combatir' : 'disparar', dos = doblesDe(p, u).some((d) => (tipo === 'combatir' ? d.combatir : tipo === 'disparar' ? d.disparar && !(d.disparar.sinMover && a.movido > 0) : false))
    if (!dos || veces > 1 || a.hechas.filter((x) => x === otra).length > 1) return no('Ya ha hecho esta acción en esta activación')
  }
  // Con un arma Pesada ya usada no se mueve, salvo con la acción que ella permita.
  if (['reposicionarse', 'correr', 'cargar', 'retroceder'].includes(tipo) && !libre0?.salta) { const w = armasDe(p, u).find((x) => a.armas?.includes(x.id) && x.reglas.some((r) => /^pesada/.test(normal(r)))), r = w && normal(w.reglas.find((x) => /^pesada/.test(normal(x)))!); if (r && !r.includes(tipo)) return no('Ha disparado un arma Pesada: ya no puede moverse') }
  const oculto = u.orden === 'ocultar', trabado = !!encima?.length, libre = encima !== null && !trabado
  switch (tipo) {
    case 'reposicionarse':
      if (trabado && !puedeSi('cargar-trabado')) return no('Tiene un enemigo encima')
      if (hay('cargar') || hay('retroceder')) return no('No tras Cargar o Retroceder')
      break
    case 'correr':
      if (trabado) return no('Tiene un enemigo encima')
      if (hay('cargar') && !puedeSi('correr-tras-cargar')) return no('No tras Cargar')
      break
    case 'retroceder':
      if (libre) return no('No tiene enemigos encima')
      if (hay('reposicionarse') || hay('cargar')) return no('No tras Reposicionarse o Cargar')
      break
    case 'cargar':
      if (oculto && !puedeSi('cargar-oculto')) return no('Oculto: no puede Cargar')
      if (trabado && !puedeSi('cargar-trabado')) return no('Ya tiene un enemigo encima')
      if (hay('reposicionarse') || hay('correr') || hay('retroceder')) return no('No tras otro movimiento')
      break
    case 'disparar':
      if (oculto && !armasDe(p, u).some((w) => w.tipo === 'distancia' && esSilenciosa(p, u, w))) return no('Oculto: solo con un arma Silenciosa')
      if (trabado && !puedeSi('dispara-trabado') && !armasDe(p, u).some((w) => w.reglas.some((r) => normal(r) === 'explosiva') && !(u.usos[w.id] ?? 0))) return no('Tiene un enemigo encima')
      break
    case 'combatir':
      if (id === 'combatir' && !armasDe(p, u).some((w) => w.tipo === 'cuerpo' && w.ataques > 0)) return no('No lleva armas de combate')
      if (id === 'combatir' && libre) return no('No tiene enemigos encima')
      if (id !== 'combatir' && oculto) return no('Exige orden de Trabarse')
      break
    case 'recoger':
      if (trabado && !puedeSi('mision-trabado')) return no('Tiene un enemigo encima')
      if (puedeSi('no-recoge')) return no('No puede llevar marcadores')
      if (p.objetivos.some((o) => o.portador === u.id)) return no('Ya lleva un marcador')
      break
    case 'colocar':
      if (p.modo === 'tablero' && !p.objetivos.some((o) => o.portador === u.id)) return no('No lleva ningún marcador')
      if (hay('recoger')) return no('Lo recogió en esta activación')
      break
    case 'mision':
      if (trabado && !puedeSi('mision-trabado')) return no('Tiene un enemigo encima')
      break
    case 'guardia':
      if (!p.cerrado && !puedeSi('guardia-abierta')) return no('Solo en zonas de combate cerrado')
      if (oculto && !puedeSi('guardia-oculto')) return no('Exige orden de Trabarse')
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
  const salta = p.activa?.unidad === u.id ? p.activa.libre?.salta : undefined
  if (salta) return salta
  const mov = movDe(p, u)
  const extra = id === 'reposicionarse' && p.bandos[u.lado].gambitos.includes('golpead-deprisa') ? 1 : 0
  const mas = extra + fuentesDe(p, u).flatMap((x) => x.mueve ?? []).reduce((s, m) => s + ((!m.si || cumplen(p, u, null, m.si)) && (m.en ?? ['reposicionarse', 'cargar', 'retroceder']).includes(id as 'cargar') ? m.mas : 0), 0), r = varias(p, u)
  const libre = r?.mov === undefined ? Infinity : Math.max(0, r.mov - gastado(p, u).mov - (p.activa?.unidad === u.id ? p.activa.movido : 0))
  const entra = topeEntrada(p, u), quedaEntrada = entra ? Math.max(0, entra.mov - (p.activa?.unidad === u.id ? p.activa.movido : 0)) : Infinity
  const max = Math.min(libre, quedaEntrada, (id === 'correr' ? 3 : id === 'cargar' ? mov + 2 : mov) + mas)
  const tope = p.activa?.unidad === u.id ? p.activa.libre?.max : undefined
  return Math.min(tope ?? Infinity, reaccion ? Math.min(2, max) : max)
}

/** Pulgadas de más por trepar o cruzar terreno, con su explicación. */
export function costeTerreno(p: Partida, u: Unidad, ruta: Punto[], aPie = false): { extra: number; motivos: string[]; trepa: boolean } {
  let extra = 0, trepa = false
  const fs = fuentesDe(p, u), con = (x: Rasgo) => conRasgo(p, u, fs, x)
  if (con('atraviesa-terreno') || (con('vuela') && !aPie)) return { extra: 0, motivos: [], trepa: false }
  let gratis = con('trepa-libre') ? 99 : con('trepa-2') ? 2 : 0
  const motivos: string[] = [], r = radioPeana(agenteDe(p, u).peana)
  for (const z of p.terreno) {
    const c = clases[z.tipo]
    if (!c) continue
    const tramos = ruta.slice(1).map((q, i) => [ruta[i], q] as const), cruza = tramos.some(([a, b]) => cruzaPieza(a, b, z))
    if (z.tipo === 'alambre') { if (tramos.some(([a, b]) => cruzaPieza(a, b, z) || distanciaPieza(b, z) - r <= 1)) { extra += 1; motivos.push(`+1" por ${c.nombre.toLowerCase()}`) } continue }
    // Quien ya está encima se deja caer: hasta 2" de altura no cuestan.
    if (!cruza || distanciaPieza(ruta[0], z) === 0) { if (cruza && c.alto > 2 && !con('baja-libre')) { extra += Math.ceil(c.alto - 2); motivos.push(`+${Math.ceil(c.alto - 2)}" por bajar de ${c.nombre.toLowerCase()}`) } continue }
    const alto = con('sube-2') ? 2 : Math.max(2, Math.ceil(c.alto)), sube = Math.max(0, alto - gratis)
    gratis = 0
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
  // Hay pulgadas de más que solo valen si acaba donde pide la regla.
  for (const f of fuentesDe(p, u)) for (const m of [f.mueve ?? []].flat()) if (m.acaba && (m.en ?? ['reposicionarse', 'cargar', 'retroceder']).includes(id as 'cargar') && coste > max - m.mas) { const q = pegaAcaba(p, u, { acciones: [], acaba: m.acaba }, destino); if (q) return no(`${f.nombre}: ${q.charAt(0).toLowerCase()}${q.slice(1)}`) }
  // Volando, Cargar no da pulgadas de más.
  if (id === 'cargar' && coste > max - 2 && ruta.length > 1 && rasgo(p, u, 'vuela') && costeTerreno(p, u, ruta, true).extra > 0) return no('Volando sobre terreno, Cargar no da pulgadas de más')
  if (coste > max) return no(`Recorre ${coste}" y su máximo es ${max}"`)
  for (const o of p.unidades) {
    const e = !o.caida && o.id !== u.id && disco(p, o)
    if (e && distancia(d, e) < d.r + e.r - 0.02) return no(`Choca con ${o.nombre}`)
  }
  const enemigos = vivas(p, otro(u.lado)).map((e) => disco(p, e)).filter((x): x is Disco => !!x), toca = (a: Disco, b: Disco) => enControl(a, b, p.terreno, clases), encima = enemigos.some((x) => toca(d, x))
  if (id === 'correr' && ruta.length > 1 && costeTerreno(p, u, ruta).trepa) return no('Al Correr no se puede trepar')
  // Reposicionarse y Correr tampoco pueden atravesar zonas de control enemigas.
  const l = p.activa?.unidad === u.id ? p.activa.libre : undefined
  if (id !== 'cargar' && id !== 'retroceder' && !rasgo(p, u, 'atraviesa-enemigos') && !rasgo(p, u, 'vuela'))
    for (let i = 1; i < ruta.length; i++) for (let k = 0; k <= 12; k++) {
      const q = { x: ruta[i - 1].x + ((ruta[i].x - ruta[i - 1].x) * k) / 12, y: ruta[i - 1].y + ((ruta[i].y - ruta[i - 1].y) * k) / 12, r: d.r }
      if (enemigos.some((x) => toca(q, x))) return no('El recorrido cruza una zona de control enemiga')
    }
  if (l?.contra && id === 'cargar') { const c = disco(p, unidad(p, l.contra)); if (c && separacion(d, c) > 1) return no(`Tiene que acabar junto a ${unidad(p, l.contra).nombre}`) }
  const pega = l?.acaba && pegaAcaba(p, u, l, destino)
  if (pega) return no(pega)
  // Al Cargar, quien entra en la zona de control de un enemigo sin compañeros encima ya no puede dejarla.
  if (id === 'cargar' && ruta.length > 1 && !rasgo(p, u, 'vuela') && !rasgo(p, u, 'atraviesa-enemigos')) for (const e of vivas(p, otro(u.lado))) {
    const x = disco(p, e)
    if (!x || toca(d, x) || toca({ ...ruta[0], r: d.r }, x) || vivas(p, u.lado).some((m) => { const o = m.id !== u.id && disco(p, m); return !!o && toca(o, x) })) continue
    if (ruta.slice(1).some((b, i) => aTramo(x, ruta[i], b) - x.r - d.r <= 1 && Array.from({ length: 13 }, (_, k) => ({ x: ruta[i].x + ((b.x - ruta[i].x) * k) / 12, y: ruta[i].y + ((b.y - ruta[i].y) * k) / 12, r: d.r })).some((q) => toca(q, x)))) return no(`Al pasar junto a ${e.nombre} ya no puede alejarse de él`)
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
  | { t: 'gambito'; lado: Lado; ids: string[]; /** Sustituye al que hubiera, ya en el tiroteo */ cambia?: boolean }
  | { t: 'ardid'; lado: Lado; id: string; pm: number }
  | { t: 'pasar'; lado: Lado }
  | { t: 'activar'; unidad: string; orden: Orden; /** Lo que saca el veneno que tira 1D3 */ veneno?: number; /** Daño de otras fichas que arden */ quema?: number }
  | { t: 'reaccionar'; unidad: string }
  | { t: 'sinReaccion' }
  | { t: 'accion'; id: string; nombre: string; pa: number; como?: string }
  | { t: 'mover'; id: string; nombre: string; pa: number; destino: Punto; coste: number; ruta?: Punto[]; /** El rival ya ha decidido si lo impide */ visto?: boolean }
  | { t: 'tirada'; valores: [number, number] }
  | { t: 'asaltar'; asalto: Asalto }
  | { t: 'asalto'; cambio: Partial<AsaltoDisparo> | Partial<AsaltoLucha> }
  | { t: 'finAsalto' }
  | { t: 'usarObjeto'; lado: Lado; objeto?: string; clave?: string }
  | { t: 'terminarActivacion' }
  | { t: 'dano'; unidad: string; dano: number; fuente: string; /** Dados que lo han herido */ dados?: number }
  | { t: 'curar'; unidad: string; heridas: number; fuente: string }
  | { t: 'ficha'; unidad: string; ficha: string; cambio: number }
  | { t: 'efecto'; unidad: string; efecto: EfectoVivo }
  | { t: 'quitarEfecto'; unidad: string; id: string }
  | { t: 'orden'; unidad: string; orden: Orden }
  | { t: 'usarArma'; unidad: string; arma: string }
  | { t: 'pm'; lado: Lado; cambio: number; motivo: string }
  | { t: 'primaria'; lado: Lado; op: Operacion }
  | { t: 'objetivo'; id: string; cambio: Partial<Objetivo>; texto?: string }
  | { t: 'marcador'; tipo: string; lado: Lado; pos: Punto; unico?: boolean; puntos?: number; hasta?: 'punto' | 'partida' | 'dueno' | 'cae'; por?: string; /** Pueden estar tantos a la vez */ cuantos?: number }
  | { t: 'quitarMarcador'; id: string }
  | { t: 'pieza'; pieza: Pieza }
  | { t: 'quitarPieza'; id: string }
  | { t: 'puntuar'; lado: Lado; op: 'critica' | 'tactica'; punto: number; pv: number }
  | { t: 'cerrarPunto' }
  | { t: 'nota'; texto: string; lado?: Lado; tipo?: string }
  /** Gasta un ardid o un objeto con uso propio. `para` es quien recibe sus cambios */
  | { t: 'usar'; lado: Lado; id: string; nombre: string; pm: number; clase: 'ardid' | 'objeto' | 'regla' | 'accion'; /** Puntos propios que gasta */ puntos?: { id: string; n: number }; gambito?: boolean; /** Ya se había pagado */ deriva?: boolean; /** Responde a una oferta */ oferta?: boolean; unidad?: string; para?: string; dura: EfectoVivo['caduca']; /** Solo durante el ataque en curso */ asalto?: boolean; /** Objeto que lo ha dejado gratis */ vale?: string; elegido?: string; opcion?: string; k?: number; /** Clave con la que cuenta sus usos */ cuenta?: string; ata?: string; /** Ha fallado y no gasta sus usos */ falla?: boolean }
  | { t: 'libre'; unidad: string; libre: Libre; nombre: string }
  | { t: 'tanda'; tanda: Tanda }
  | { t: 'finTanda' }
  /** Quita la primera oferta pendiente */
  | { t: 'resuelta' }
  /** Una acción que el rival todavía puede estorbar */
  | { t: 'anuncia'; en: 'mision-rival'; unidad: string; luego: Suceso[] }
  | { t: 'siguiente'; lado: Lado; unidad: string }
  | { t: 'ceder'; lado: Lado }
  /** El rival impide que se active: vuelve a estar listo, pero antes tiene que ir otro */
  | { t: 'anular'; unidad: string }
  | { t: 'retocar'; cambio: { extra?: number; veta?: string[] } }
  | { t: 'cupo'; lado: Lado; objeto: string; n: number }
  /** Sigue lo que esperaba a que el rival decidiera */
  | { t: 'prosigue'; luego: Suceso[] }
  | { t: 'elegir'; lado: Lado; id: string; elegido: string }
  | { t: 'destino'; lado: Lado; dados: number[] }
  | { t: 'puntos'; lado: Lado; id: string; cambio: number; motivo: string }
  | { t: 'gastaPA'; n: number }
  /** El blanco deja de serlo: quien disparaba puede elegir otro si lo tiene */
  | { t: 'ciega'; unidad: string; otro: boolean }

/** Fase en la que cada suceso tiene sentido. Los que no aparecen son correcciones de mesa y valen siempre. */
const FASE_DE: Partial<Record<Suceso['t'], Fase[]>> = {
  autodesplegar: ['despliegue'], terminarDespliegue: ['despliegue'], tirada: ['iniciativa'], iniciativa: ['iniciativa'], gambito: ['gambitos', 'tiroteo'], pasar: ['gambitos'], ardid: ['gambitos', 'tiroteo'],
  activar: ['tiroteo'], reaccionar: ['tiroteo'], sinReaccion: ['tiroteo'], accion: ['tiroteo'], mover: ['tiroteo'], terminarActivacion: ['tiroteo'], asaltar: ['tiroteo'], asalto: ['tiroteo'], finAsalto: ['tiroteo'],
  puntuar: ['puntuacion'], cerrarPunto: ['puntuacion'],
}
/** Motivo por el que un suceso no encaja con el estado actual, o null si es válido. */
export function rechazo(p: Partida, s: Suceso): string | null {
  const fases = FASE_DE[s.t]
  if (fases && !fases.includes(p.fase) && !(p.activa?.libre && FASE_DE[s.t]?.[0] === 'tiroteo')) return `Eso no corresponde a la fase de ${p.fase}`
  const existe = (id: string) => p.unidades.some((u) => u.id === id)
  if ('unidad' in s && s.unidad !== undefined && !existe(s.unidad)) return 'Ese agente no está en la partida'
  // Lo que ha quedado pendiente se decide antes de seguir.
  if (!p.asalto && !p.activa?.libre && ['accion', 'mover', 'activar', 'reaccionar', 'sinReaccion', 'terminarActivacion', 'asaltar', 'pasar', 'gambito', 'ardid', 'usar', 'cerrarPunto', 'tanda'].includes(s.t)) {
    // Una oferta puede abrir una tanda: se juega cuando ya no quede nada por contestar.
    if (p.ofertas?.length && s.t !== 'tanda' && !(s.t === 'usar' && s.oferta)) return `Antes hay que decidir sobre ${usableDe(p, p.ofertas[0])?.nombre ?? 'una regla'}`
    if (p.tanda && !(s.t === 'usar' && s.oferta) && !(s.t === 'tanda' && s.tanda.id === p.tanda.id)) return 'Termina antes las acciones gratis'
  }
  switch (s.t) {
    case 'transformar': { const u = unidad(p, s.unidad); return u.caida ? 'Ese agente ya ha caído' : !p.equipos[u.lado].agentes.some((a) => a.id === s.agente) ? 'Esa ficha no es de su equipo' : u.agente === s.agente ? 'Ya es esa ficha' : null }
    case 'terminarDespliegue': return p.modo === 'tablero' && p.unidades.some((u) => !u.pos && !u.reserva) ? 'Faltan agentes por desplegar' : null
    case 'colocar': { const u = unidad(p, s.unidad); return p.fase === 'tiroteo' && u.reserva && s.pos ? aunNoEntra(p, u) : null }
    case 'reserva': { const u = unidad(p, s.unidad); return u.caida ? 'Ese agente ya ha caído' : p.fase === 'despliegue' && s.si ? motivoReserva(p, u) : null }
    case 'gambito': return p.fase === 'gambitos' && p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'pasar': return p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'ardid': return p.bandos[s.lado].pm < s.pm ? 'No quedan puntos de mando' : s.id !== 'repeticion' && p.bandos[s.lado].ardides.includes(s.id) ? 'Ese ardid ya se ha usado en este punto' : p.fase === 'gambitos' && p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'activar': { const u = unidad(p, s.unidad); return p.activa ? 'Ya hay un agente activo' : u.caida || !u.lista ? `${u.nombre} no está listo` : u.lado !== p.turno ? 'No es el turno de ese bando' : p.siguiente?.ya && (p.siguiente.claves ? !conClaves(agenteDe(p, u), p.siguiente.claves) : p.siguiente.unidad !== u.id) ? p.siguiente.claves ? `Activación en grupo: ahora va otro como ${unidad(p, p.siguiente.unidad).nombre}` : `Ahora le toca a ${unidad(p, p.siguiente.unidad).nombre}, o cede el turno` : u.reserva && entradas(p, u.lado).motivo ? entradas(p, u.lado).motivo: !activables(p, u.lado).includes(u) ? (u.efectos.some((e) => e.espera) ? `Tiene que esperar a ${u.efectos.find((e) => e.espera)!.espera} activaciones de los suyos` : 'Antes tiene que activarse otro') : u.reserva ? entradas(p, u.lado).motivo : null }
    case 'reaccionar': return p.activa ? 'Ya hay un agente activo' : puedenReaccionar(p, p.turno).some((u) => u.id === s.unidad) ? null : 'Ese agente no puede reaccionar'
    case 'accion': case 'mover': {
      if (!p.activa) return 'No hay ningún agente activo'
      if (p.asalto) return 'Resuelve antes el ataque en curso'
      if (p.activa.libre) return p.activa.hechas.length >= (p.activa.libre.n ?? 1) ? 'Ya ha hecho su acción gratis' : null
      const limite = limitePA(p)
      return p.activa.pa + s.pa > limite ? 'No quedan puntos de acción' : null
    }
    case 'asaltar': return !p.activa ? 'No hay ningún agente activo' : p.asalto ? 'Ya hay un ataque en curso' : null
    case 'asalto': return p.asalto ? null : 'El ataque ya ha terminado'
    case 'terminarActivacion': return p.asalto ? 'Resuelve antes el ataque en curso' : !p.activa ? 'No hay ningún agente activo' : null
    case 'dano': return unidad(p, s.unidad).caida ? 'Ese agente ya ha caído' : null
    case 'gastaPA': return p.activa && !p.activa.libre && p.activa.pa + s.n > limitePA(p) ? 'No le quedan PA' : null
    case 'usar': return p.bandos[s.lado].pm < s.pm ? 'No quedan puntos de mando' : s.gambito && p.fase === 'gambitos' && p.turno !== s.lado ? 'Es el turno de gambito del otro jugador' : null
    case 'resuelta': return p.ofertas?.length ? null : 'No hay nada pendiente'
    case 'ceder': return p.turno !== s.lado || p.activa ? 'No es tu turno' : p.siguiente?.claves ? 'La activación en grupo no se puede dejar pasar' : null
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
  if (p.activa && ((p.fase !== 'tiroteo' && !p.activa.libre) || !vivo(p.activa.unidad))) p.activa = p.activa.libre?.previa ?? null
  if (p.tanda && !p.equipos[p.tanda.lado]) p.tanda = null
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
        pos: null, fichas: Object.fromEntries((b.equipo.fichas ?? []).filter((f) => f.empieza && conClaves(ag, f.claves)).map((f) => [f.id, f.empieza!])), efectos: [], usos: {},
      }
    })
  })
  const p: Partida = {
    schemaVersion: VERSION_PARTIDA, id: nuevoId('partida'), creada: new Date().toISOString(), nombre: a.nombre, modo: a.modo, instruccion: a.instruccion, control: 'miniaturas', ias: a.ias, cuenta: a.cuenta,
    mapa: mapa.id, suelo: mapa.suelo, critica: a.critica, cerrado: !!a.cerrado,
    equipos: [a.bandos[0].equipo, a.bandos[1].equipo],
    bandos: a.bandos.map((b) => ({
      nombre: b.nombre, equipo: b.objetos, pm: 2, usosEquipo: {}, gambitos: [], ardides: [], tactica: b.tactica, primaria: null,
      pv: { critica: [0, 0, 0, 0], tactica: [0, 0, 0, 0] }, inicial: b.agentes.filter((s) => !b.equipo.agentes.find((a) => a.id === s.agente)?.prescindible).length,
      ...(b.equipo.contadores ? { puntos: Object.fromEntries(b.equipo.contadores.map((c) => [c.id, c.empieza ?? 0])) } : {}),
    })) as unknown as [Bando, Bando],
    unidades, terreno: mapa.terreno.map((z, i) => ({ ...z, id: `z${i}` })),
    objetivos: mapa.objetivos.map(([x, y], i) => ({ id: `o${i}`, x, y, portador: null, marca: null, control: null })),
    marcadores: [], punto: 1, fase: a.modo === 'mesa' ? 'iniciativa' : 'despliegue', iniciativa: null, turno: 0, pases: 0, activa: null, asalto: null, rastro: null, tirada: null, rev: 0, registro: [],
  }
  anotar(p, null, 'fase', `Comienza la batalla: ${a.bandos[0].nombre} contra ${a.bandos[1].nombre}`)
  if (p.modo === 'mesa') for (const l of [0, 1] as Lado[]) ofrecer(p, 'revela', l, null, null)
  return p
}

const minasDe = new WeakMap<Equipo, Set<string>>()
/** Tipos de marcador que saltan al acercarse alguien. */
function esMina(p: Partida, l: Lado, tipo: string) { const e = p.equipos[l]; let m = minasDe.get(e); if (!m) { m = new Set(usablesDe(e).filter((x) => x.uso.en === 'pisa').flatMap((x) => (x.uso.haz ?? []).map((h) => h.quita!).filter(Boolean))); minasDe.set(e, m) } return m.has(tipo) }
/** Apunta la acción en el punto; con ella acaba la protección de quien se salvó en la anterior. */
function yaHizo(p: Partida, id: string) { const u = unidad(p, p.activa!.unidad), h = hoy(p, u); u.hoy = { ...h, hechas: [...(h.hechas ?? []), id] }; for (const o of p.unidades) if (o.efectos.some((e) => e.id === 'aguanta')) o.efectos = o.efectos.filter((e) => e.id !== 'aguanta') }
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
  if (u.heridas === 0 && p.fase !== 'fin' && !daPorCaido(p, u)) {
    // Quien acaba de salvarse no puede caer en lo que queda de esa acción.
    const s = u.efectos.some((e) => e.id === 'aguanta') ? { con: 1, texto: 'aguanta en pie' } : salvado(p, u)
    if (s) { u.heridas = Math.min(antes, s.con) || 1; anotar(p, u.lado, 'curar', `${u.nombre} iba a caer (${fuente}, ${dano} de daño) y ${s.texto}`); return }
  }
  if (u.heridas === 0) {
    const lista = u.lista
    u.hoy = { ...hoy(p, u), cayoListo: lista && p.activa?.unidad !== u.id }
    u.caida = true
    u.lista = false
    quitarDe(p, u.id)
    for (const o of p.objetivos) if (o.portador === u.id) { o.portador = null; if (u.pos) { o.x = u.pos.x; o.y = u.pos.y } }
    anotar(p, u.lado, 'baja', `${u.nombre} cae (${fuente}, ${dano} de daño)`)
    const a = p.asalto, quien = a ? (a.atacante === u.id ? (a.tipo === 'lucha' ? a.blanco : null) : a.atacante) : p.activa && unidad(p, p.activa.unidad).lado !== u.lado ? p.activa.unidad : null, contra = quien ? unidad(p, quien) : null
    // Los éxitos que le quedaban sin resolver sirven a quien golpea al caer.
    const l = a?.tipo === 'lucha' ? a.lucha?.bandos[a.atacante === u.id ? 0 : 1] : undefined, golpe = l && (l.exitos.criticos ? l.dano[1] : l.exitos.normales ? l.dano[0] : 0)
    if (p.activa && quien === p.activa.unidad) p.activa.mato = true
    if (contra && contra.lado !== u.lado) contra.hoy = { ...hoy(p, contra), mato: true }
    if (p.fase !== 'fin') { const n = p.ofertas?.length ?? 0; u.lista = lista; ofrecer(p, 'baja', u.lado, u, contra?.lado !== u.lado ? contra : null); u.lista = false; if (p.ofertas) p.ofertas = p.ofertas.map((o, k) => (k >= n && golpe ? { ...o, golpe } : o)).filter((o, k) => k < n || golpe || !usableDe(p, o)?.uso.haz?.some((h) => h.dano === 'golpe')); ofrecer(p, 'baja-amigo', u.lado, null, u); if (contra && contra.lado !== u.lado && !contra.caida) ofrecer(p, 'mata', contra.lado, contra, u) }
  } else {
    anotar(p, u.lado, 'dano', `${u.nombre} sufre ${dano} (${fuente}) y queda con ${u.heridas}`)
    if (!habia && lesionado(p, u) && p.asalto) p.asalto.lesiona = [...(p.asalto.lesiona ?? []), u.id]
    if (!habia && lesionado(p, u)) anotar(p, u.lado, 'dano', `${u.nombre} está lesionado: −2" y sus armas impactan 1 peor`)
  }
}

/** Con la furia encima solo lo tumban un crítico, dos dados de un disparo o el segundo golpe normal. */
function furioso(p: Partida, u: Unidad, dados: number | undefined, fuente: string) {
  const a = p.asalto, f = p.equipos[u.lado].reglas.find((h) => h.salva?.ficha)!.salva!.ficha!
  if (!a) return
  const cae = a.tipo === 'lucha' ? a.golpe?.critico || u.fichas[f] > 1 : (dados ?? 1) > 1 || !!calcularDisparo(p, a).reparto?.criticos
  if (cae) herir(p, u, 99, fuente)
  else { if (a.tipo === 'lucha') u.fichas[f] = 2; anotar(p, u.lado, 'dano', `${u.nombre} encaja el golpe (${fuente}) sin caer: la furia lo sostiene`) }
}
/** Alguna regla propia evita que caiga: la suya, o la de un compañero cercano que lo atiende. */
function salvado(p: Partida, u: Unidad): { con: number; texto: string } | null {
  const b = p.bandos[u.lado], d = disco(p, u), encima = (o: Unidad) => !!enemigosEncima(p, o)?.length
  for (const o of [u, ...vivas(p, u.lado).filter((x) => x.id !== u.id)]) for (const h of reglasDe(p, o)) {
    const s = h.salva
    if (!s || (o.id === u.id) !== !!s.propio) continue
    if (s.ficha) { if (u.fichas[s.ficha]) continue; u.fichas[s.ficha] = 1; u.orden = 'trabar'; return { con: 1, texto: `sigue en pie: ${h.nombre}` } }
    const clave = `salva:${idRegla(h, agenteDe(p, o))}${s.batalla ? '' : `:${p.punto}`}`
    if (b.usosEquipo[clave]) continue
    if (!s.propio) { const e = disco(p, o); if (!conClaves(agenteDe(p, u), s.quien) || encima(u) || encima(o) || (p.modo === 'tablero' && (!d || !e || separacion(d, e) > (s.radio ?? 3) || !veA(p, o, u)))) continue }
    b.usosEquipo[clave] = 1
    u.efectos = [...u.efectos, { id: 'aguanta', nombre: 'No puede caer en esta acción', caduca: 'ahora' }]
    if (s.cansa) for (const x of [u, o]) x.efectos = [...x.efectos.filter((e) => e.id !== 'exhausto'), { id: 'exhausto', nombre: `${h.nombre}: −1 LPA`, lpa: -1, caduca: 'activacion' }]
    if (!s.propio) ofrecer(p, 'salvado', u.lado, o, u)
    return { con: s.con ?? 1, texto: s.propio ? `se queda con ${s.con ?? 1}: ${h.nombre}` : `${o.nombre} lo salva: ${h.nombre}` }
  }
  return null
}
/** Lo que alguien ha puesto deja de valer cuando se activa de nuevo o cae. */
function quitarDe(p: Partida, id: string) {
  for (const o of p.unidades) if (o.efectos.some((e) => e.caduca === 'dueno' && e.por === id)) o.efectos = o.efectos.filter((e) => !(e.caduca === 'dueno' && e.por === id))
  const cae = unidad(p, id).caida, va = (m: Marcador) => m.por === id && (m.hasta === 'dueno' || (m.hasta === 'cae' && cae))
  if (p.marcadores.some(va)) p.marcadores = p.marcadores.filter((m) => !va(m))
}
/** Evita callejones sin salida: si a quien le toca no le queda nada que hacer, pasa el turno o se cierra el punto. */
function normalizar(p: Partida) {
  if (p.fase !== 'tiroteo' || p.activa || p.asalto || p.tanda || p.ofertas?.length) return
  if (p.siguiente?.ya && !activables(p, p.siguiente.lado).some((o) => o.id === p.siguiente!.unidad)) { const s = p.siguiente, o = s.claves && activables(p, s.lado).find((x) => conClaves(agenteDe(p, x), s.claves)); p.siguiente = o ? { ...s, unidad: o.id } : null }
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
/** Lo elegido con esa regla vale más de un punto. */
const eterna = (e: Equipo, id: string) => usablesDe(e).some((x) => x.id === id.replace(/#\d?$/, '') && ['partida', 'dueno'].includes(x.uso.dura ?? ''))
function avanzarTurno(p: Partida, desde: Lado) {
  const rival = otro(desde)
  // Agotadas las entradas del punto, quien siga fuera queda usado.
  for (const l of [0, 1] as Lado[]) { const r = p.equipos[l].reserva, e = entradas(p, l); if (r?.porPunto && e.fuera.length && p.unidades.filter((u) => u.lado === l && u.entro === p.punto).length >= r.porPunto) for (const u of e.fuera) u.lista = false }
  if (!listas(p, 0).length && !listas(p, 1).length) return abrirPuntuacion(p)
  if (listas(p, rival).length || puedenReaccionar(p, rival).length) p.turno = rival
  else p.turno = desde
}
/** Ardid que le dejaría reaccionar estando Oculto, si se puede pagar. */
export const reaccionOculta = (p: Partida, u: Unidad) => (u.orden !== 'ocultar' || reglasDe(p, u).some((h) => h.reacciona) || fuentesDe(p, u).some((f) => f.alReaccionar) ? null : usables(p, u.lado).find((x) => x.uso.en === 'reaccion' && !vetoUso(p, x, u)) ?? null)
export function puedenReaccionar(p: Partida, l: Lado): Unidad[] {
  if (listas(p, l).length || !listas(p, otro(l)).length) return []
  return vivas(p, l).filter((u) => !u.lista && !u.reaccionado && (u.orden === 'trabar' || reglasDe(p, u).some((h) => h.reacciona) || fuentesDe(p, u).some((f) => f.alReaccionar) || !!reaccionOculta(p, u)))
}
function abrirPuntuacion(p: Partida) {
  p.fase = 'puntuacion'
  p.activa = null
  for (const l of [0, 1] as Lado[]) ofrecer(p, 'cierre', l, null, null)
  p.marcadores = p.marcadores.filter((m) => m.dura === undefined)
  if (p.punto >= 2) for (const l of [0, 1] as Lado[]) p.bandos[l].pv.critica[p.punto - 1] = propuestaCritica(p, l)
  anotar(p, null, 'fase', `Termina el tiroteo del punto de inflexión ${p.punto}`)
}
function cerrarActivacion(p: Partida) {
  const a = p.activa
  if (!a) return
  const u = unidad(p, a.unidad)
  if (a.libre) {
    p.activa = a.libre.previa
    if (a.libre.nueva && a.hechas.length) u.efectos = [...u.efectos, { id: `veta:${a.libre.nombre}`, nombre: a.libre.nombre, veta: [...a.hechas], caduca: 'punto' }]
    // Quien ya había caído se retira cuando termina.
    if (a.libre.cae && !u.caida) { u.heridas = 0; u.caida = true; u.lista = false }
    if (p.tanda && p.tanda.quedan <= 0) p.tanda = null
    if (p.activa && !p.asalto && unidad(p, p.activa.unidad).caida) cerrarActivacion(p)
    return
  }
  const r = a.reaccion ? undefined : varias(p, u), g = gastado(p, u)
  if (r) u.turnos = { punto: p.punto, veces: g.veces + 1, pa: g.pa + a.pa, mov: g.mov + a.movido }
  // Quien aún tiene otra activación en este punto sigue listo.
  u.lista = !!r && !u.caida && g.veces + 1 < r.veces && paDe(p, u) > 0
  if (!u.caida && daPorCaido(p, u)) { u.caida = true; u.heridas = 0; u.lista = false; quitarDe(p, u.id); for (const o of p.objetivos) if (o.portador === u.id) o.portador = null; anotar(p, u.lado, 'baja', `${u.nombre} se desploma al apagarse su furia`) }
  if (a.reaccion) u.reaccionado = true
  else u.efectos = u.efectos.filter((e) => e.caduca !== 'activacion')
  for (const o of p.unidades) if (o.efectos.some((e) => e.caduca === 'ahora')) o.efectos = o.efectos.filter((e) => e.caduca !== 'ahora')
  p.activa = null
  // El humo con cuenta atrás se disipa por activaciones completadas.
  if (!a.reaccion) p.marcadores = p.marcadores.flatMap((m) => (m.dura === undefined ? [m] : m.dura > 1 ? [{ ...m, dura: m.dura - 1 }] : []))
  const s = p.siguiente, tras = a.reaccion || a.detras || s ? undefined : reglasDe(p, u).find((h) => h.grupo)?.grupo, sigue = tras && activables(p, u.lado).find((o) => o.lista && o.id !== u.id && !o.reserva && conClaves(agenteDe(p, o), tras))
  if (sigue) { p.siguiente = { lado: u.lado, unidad: sigue.id, ya: true, claves: tras }; p.turno = u.lado }
  else if (s && !s.ya && s.lado === u.lado && s.unidad !== u.id && activables(p, s.lado).some((o) => o.id === s.unidad)) { s.ya = true; p.turno = s.lado } else { p.siguiente = null; avanzarTurno(p, u.lado) }
  if (!a.reaccion) for (const o of p.unidades) if (o.lado === u.lado && o.efectos.some((e) => e.espera)) o.efectos = o.efectos.flatMap((e) => (e.espera === undefined ? [e] : e.espera > 1 ? [{ ...e, espera: e.espera - 1 }] : []))
  if (!u.caida) ofrecer(p, 'fin', u.lado, u, null)
  ofrecer(p, 'fin-rival', otro(u.lado), null, u.caida ? null : u)
}
/** Copia profunda de datos sencillos (objetos, listas y valores), que es todo lo que hay en una partida. Más rápida que la del navegador. */
function copiar<T>(x: T): T {
  if (x === null || typeof x !== 'object') return x
  if (Array.isArray(x)) { const n = x.length, r = new Array(n); for (let i = 0; i < n; i++) r[i] = copiar(x[i]); return r as T }
  const r: Record<string, unknown> = {}
  for (const k in x) r[k] = copiar(x[k])
  return r as T
}

/** Aplica un suceso y devuelve una partida nueva. Nunca modifica la original. */
export function aplicar(previa: Partida, s: Suceso): Partida {
  // Los equipos y el terreno nunca se retocan por dentro, y del registro solo crece la lista: no hace falta copiarlos enteros.
  const p: Partida = { ...copiar({ ...previa, equipos: null as unknown as Partida['equipos'], terreno: [], registro: [] }), equipos: previa.equipos, terreno: previa.terreno, registro: [...previa.registro], rev: previa.rev + 1 }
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
      for (const l of [0, 1] as Lado[]) ofrecer(p, 'revela', l, null, null)
      anotar(p, null, 'fase', 'Despliegue completado. Todos los agentes empiezan ocultos')
      break
    case 'iniciativa': {
      p.iniciativa = s.ganador
      p.turno = s.ganador
      p.pases = 0
      p.tirada = null
      { let k = 0; p.marcadores = p.marcadores.map((m) => (m.tipo === 'humo' && m.dura === undefined && !m.hasta && s.humos ? { ...m, dura: s.humos[k++] ?? 1 } : m)) }
      for (const l of [0, 1] as Lado[]) {
        const gana = p.punto === 1 || l === s.ganador ? 1 : 2
        p.bandos[l].pm += gana
        p.bandos[l].gambitos = []
        p.bandos[l].ardides = []
        delete p.bandos[l].destino
        for (const c of p.equipos[l].contadores ?? []) if (c.borra && p.bandos[l].puntos) p.bandos[l].puntos![c.id] = 0
      }
      for (const u of p.unidades) if (!u.caida) { u.lista = true; u.reaccionado = false; u.efectos = u.efectos.filter((e) => e.caduca !== 'punto') }
      p.siguiente = null
      for (const o of p.objetivos) delete o.firme
      for (const l of [0, 1] as Lado[]) for (const k of Object.keys(p.bandos[l].elegidos ?? {})) if (!eterna(p.equipos[l], k)) delete p.bandos[l].elegidos![k]
      p.marcadores = p.marcadores.filter((m) => !['moscas', 'barrer'].includes(m.tipo) && m.hasta !== 'punto')
      // En cada preparación, los marcadores con puntos pierden uno y a cero se retiran.
      p.marcadores = p.marcadores.flatMap((m) => (m.puntos === undefined ? [m] : m.puntos > 1 ? [{ ...m, puntos: m.puntos - 1 }] : []))
      p.fase = 'gambitos'
      anotar(p, s.ganador, 'fase', `${p.bandos[s.ganador].nombre} tiene la iniciativa en el punto ${p.punto}`)
      for (const l of [s.ganador, otro(s.ganador)]) ofrecer(p, 'preparacion', l, null, null)
      break
    }
    case 'tirada': p.tirada = s.valores; anotar(p, null, 'dados', `Iniciativa: ${s.valores[0]} contra ${s.valores[1]}`); if (!p.ofertas?.length && p.instruccion !== true) for (const l of [0, 1] as Lado[]) ofrecer(p, 'iniciativa', l, null, null); break
    case 'gambito': {
      const b = p.bandos[s.lado], g = p.equipos[s.lado].gambitos
      b.gambitos = s.cambia && s.ids.length ? [...b.gambitos.slice(1), ...s.ids] : s.ids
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
      if (p.pases >= 2) { p.fase = 'tiroteo'; p.pases = 0; p.turno = p.iniciativa ?? 0; anotar(p, null, 'fase', `Comienza el tiroteo del punto ${p.punto}`); for (const l of [p.turno, otro(p.turno)]) ofrecer(p, 'empieza', l, null, null) }
      else p.turno = otro(s.lado)
      break
    case 'activar': {
      const u = unidad(p, s.unidad)
      const antes = u.orden
      u.orden = daPorCaido(p, u) ? 'trabar' : s.orden
      p.ultimo = null
      u.efectos = u.efectos.filter((e) => e.caduca !== 'propia')
      quitarDe(p, u.id)
      p.activa = { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: false, antes, ...(p.siguiente?.claves ? { detras: true } : {}) }
      p.turno = u.lado
      p.siguiente = null
      for (const o of p.unidades) if (o.lado === u.lado) o.efectos = o.efectos.filter((e) => e.id !== 'vetado')
      anotar(p, u.lado, 'activar', `${u.nombre} se activa: ${s.orden === 'trabar' ? 'Trabarse' : 'Ocultarse'}`)
      if (u.fichas.veneno) herir(p, u, s.veneno ?? 1, 'veneno')
      if (s.quema) herir(p, u, s.quema, 'las llamas')
      if (u.caida) cerrarActivacion(p)
      else { ofrecer(p, 'activa-rival', otro(u.lado), null, u); ofrecer(p, 'activa', u.lado, u, null); u.hoy = { ...hoy(p, u), activado: true } }
      break
    }
    case 'reaccionar': {
      const u = unidad(p, s.unidad)
      // Quien reacciona estando Oculto por una regla suya pasa antes a Trabado.
      const solo = u.orden === 'ocultar' && !reglasDe(p, u).some((h) => h.reacciona) ? fuentesDe(p, u).find((f) => f.alReaccionar)?.alReaccionar ?? p.equipos[u.lado].ardides.find((x) => x.alReaccionar && p.bandos[u.lado].ardides.includes(x.id))?.alReaccionar : undefined
      if (u.orden === 'ocultar' && !reglasDe(p, u).some((h) => h.reacciona)) u.orden = 'trabar'
      p.activa = { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: true, antes: u.orden, ...(solo ? { solo } : {}) }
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
      yaHizo(p, s.como ?? s.id)
      anotar(p, unidad(p, a.unidad).lado, 'accion', `${unidad(p, a.unidad).nombre}: ${s.nombre} (${s.pa} PA)`)
      break
    }
    case 'mover': {
      const a = p.activa!, u = unidad(p, a.unidad)
      if (s.id === 'retroceder' && !s.visto && !a.libre && ofrecer(p, 'retrocede-rival', otro(u.lado), null, u, [{ ...s, visto: true }])) break
      a.pa += s.pa
      a.hechas.push(s.id)
      yaHizo(p, s.id)
      a.movido += s.coste
      p.rastro = { unidad: u.id, accion: s.id, ruta: s.ruta ?? (u.pos ? [u.pos, s.destino] : [s.destino]) }
      u.pos = s.destino
      for (const o of p.objetivos) if (o.portador === u.id) { o.x = s.destino.x; o.y = s.destino.y }
      anotar(p, u.lado, 'accion', `${u.nombre}: ${s.nombre}, ${s.coste}" (${s.pa} PA)`)
      u.hoy = { ...hoy(p, u), movido: true }
      for (const m of p.marcadores) { const d = disco(p, u)!; if (m.mina && Math.hypot(m.x - d.x, m.y - d.y) - d.r - 0.4 <= 1) ofrecer(p, 'pisa', m.lado, null, u, undefined, undefined, m.tipo) }
      for (const f of p.equipos[u.lado].fichas ?? []) if (f.tramos && conClaves(agenteDe(p, u), f.claves)) { const n = s.id === 'retroceder' ? 0 : f.tramos.filter((t) => s.coste >= t).length; if (n) u.fichas[f.id] = n; else delete u.fichas[f.id] }
      if (!a.libre) { if (s.id === 'cargar') { const d = disco(p, u)!; const o = vivas(p, otro(u.lado)).filter((e) => { const x = disco(p, e); return x && enControl(x, d, p.terreno, clases) })[0]; if (o) { ofrecer(p, 'cargo', u.lado, u, o); ofrecer(p, 'carga-rival', o.lado, o, u); ofrecer(p, 'carga-amigo', o.lado, null, u) } } ofrecer(p, 'mueve-rival', otro(u.lado), null, u); if (s.id === 'retroceder') ofrecer(p, 'retirada', u.lado, u, null) }
      break
    }
    case 'terminarActivacion': cerrarActivacion(p); break
    case 'asaltar': p.asalto = s.asalto; { const u = unidad(p, s.asalto.atacante); u.hoy = { ...hoy(p, u), ataco: true } } if (s.asalto.tipo === 'disparo' && p.activa) p.activa.armas = [...(p.activa.armas ?? []), s.asalto.arma]; if (s.asalto.tipo === 'disparo' && p.activa && s.asalto.blanco) p.activa.tiro = s.asalto.blanco; break
    case 'asalto': p.asalto = { ...p.asalto!, ...s.cambio } as Asalto; { const g = p.asalto.tipo === 'lucha' && 'golpe' in s.cambio ? p.asalto.golpe : null; if (g?.critico) p.asalto.criticos = [...new Set([...(p.asalto.criticos ?? []), g.de])] } break
    case 'finAsalto': {
      const a = p.asalto
      if (a?.tipo === 'disparo' && a.blanco && a.defensa && Object.keys(a.hirio ?? {}).length && calcularDisparo(p, a).guardado?.exitos.criticos) a.criticos = [a.atacante]
      for (const o of p.unidades) if (o.efectos.some((e) => e.id === 'aguanta')) o.efectos = o.efectos.filter((e) => e.id !== 'aguanta')
      if (a) p.ultimo = { atacante: a.atacante, criticos: a.criticos, lesiona: a.lesiona, ...(a.tipo === 'disparo' ? { tipo: a.tipo, arma: a.arma } : { tipo: a.tipo, armas: a.armas }) }
      // Hay equipos que cuentan los seises de sus ataques.
      if (a) for (const [id, ds] of a.tipo === 'disparo' ? [[a.atacante, a.ataque] as const] : [[a.atacante, a.dados[0]] as const, [a.blanco, a.dados[1]] as const]) { const u = id ? unidad(p, id) : null, c = u && p.equipos[u.lado].contadores?.find((x) => x.porSeis), n = ds?.filter((d) => d.valor === 6).length; if (u && c && n) { const b = p.bandos[u.lado]; (b.puntos ??= {})[c.id] = Math.min(c.max ?? 99, (b.puntos[c.id] ?? 0) + n) } }
      p.asalto = null
      if (!a) break
      const at = unidad(p, a.atacante), bl = a.blanco ? unidad(p, a.blanco) : null, hirio = a.hirio ?? {}
      for (const id of a.tipo === 'disparo' ? a.hechos : []) { const o = unidad(p, id); if (o.lado !== at.lado) o.hoy = { ...hoy(p, o), tiros: (hoy(p, o).tiros ?? 0) + 1 } }
      for (const o of [at, bl]) if (o?.efectos.some((e) => e.caduca === 'ataque')) o.efectos = o.efectos.filter((e) => e.caduca !== 'ataque')
      if (!at.caida) ofrecer(p, 'ataco', at.lado, at, bl?.caida ? null : bl)
      // Las respuestas llegan con el ataque ya cerrado.
      if (a.tipo === 'lucha' && bl) { if (!at.caida) ofrecer(p, 'combatio', at.lado, at, bl.caida ? null : bl); if (!bl.caida) ofrecer(p, 'combatio-rival', bl.lado, bl, at.caida ? null : at) }
      for (const id of Object.keys(hirio)) { const o = unidad(p, id), c = id === a.atacante ? bl : at; if (!o.caida && c && !c.caida && c.lado !== o.lado) ofrecer(p, 'atacado', o.lado, o, c) }
      for (const o of [at, bl]) if (o && !o.caida && Object.keys(hirio).some((id) => unidad(p, id).lado !== o.lado && (a.tipo === 'lucha' || o === at))) ofrecer(p, 'hiere', o.lado, o, o === at ? bl ?? (a.tipo === 'disparo' && a.hechos[0] ? unidad(p, a.hechos[0]) : null) : at, undefined, Object.entries(a.impactos ?? {}).reduce((s, [id, n]) => s + (unidad(p, id).lado !== o.lado ? n : 0), 0))
      break
    }
    case 'usarObjeto': { const b = p.bandos[s.lado]; if (s.objeto) b.usosEquipo[s.objeto] = (b.usosEquipo[s.objeto] ?? 0) + 1; if (s.clave) b.ardides.push(s.clave); break }
    case 'dano': if (p.asalto && s.dados) p.asalto.impactos = { ...p.asalto.impactos, [s.unidad]: (p.asalto.impactos?.[s.unidad] ?? 0) + s.dados }; if (p.asalto) p.asalto.hirio = { ...p.asalto.hirio, [s.unidad]: (p.asalto.hirio?.[s.unidad] ?? 0) + s.dano }; if (p.asalto) { const o = unidad(p, s.unidad); o.hoy = { ...hoy(p, o), dolido: true } } { const o = unidad(p, s.unidad); if (daPorCaido(p, o)) furioso(p, o, s.dados, s.fuente); else herir(p, o, s.dano, s.fuente); if (o.efectos.some((e) => e.id === 'aguanta') && p.asalto?.tipo === 'lucha' && p.asalto.lucha) p.asalto.lucha.acabada = true } if (p.asalto?.tipo === 'lucha' && p.asalto.lucha) { const a = p.asalto, l = a.lucha!, b = s.unidad === a.atacante ? l.bandos[0] : s.unidad === a.blanco ? l.bandos[1] : null; if (b) { b.heridas = Math.min(b.heridas, unidad(p, s.unidad).heridas); if (b.heridas <= 0) l.acabada = true } } break
    case 'curar': {
      const u = unidad(p, s.unidad), max = agenteDe(p, u).heridas, antes = u.heridas
      u.heridas = Math.min(max, u.heridas + s.heridas)
      if (u.caida && u.heridas > 0) { u.caida = false; u.lista = p.fase !== 'tiroteo' || !hoy(p, u).activado; u.efectos = []; u.fichas = {} }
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
      // Lo que dura hasta que vuelva su dueño solo puede estar sobre uno a la vez.
      if (s.efecto.caduca === 'dueno') for (const o of p.unidades) if (o.id !== u.id && o.efectos.some((e) => e.id === s.efecto.id && e.por === s.efecto.por && !s.efecto.nombre.endsWith('·'))) o.efectos = o.efectos.filter((e) => !(e.id === s.efecto.id && e.por === s.efecto.por))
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
    case 'marcador': if (s.cuantos) { const ya = p.marcadores.filter((m) => m.tipo === s.tipo && m.lado === s.lado); if (ya.length >= s.cuantos) p.marcadores = p.marcadores.filter((m) => m.id !== ya[0].id) } else if (s.unico) p.marcadores = p.marcadores.filter((m) => m.tipo !== s.tipo || m.lado !== s.lado); p.marcadores.push({ id: `m${Date.now().toString(36)}${p.marcadores.length}`, tipo: s.tipo, lado: s.lado, ...s.pos, ...(s.puntos ? { puntos: s.puntos } : {}), ...(s.hasta && s.hasta !== 'partida' ? { hasta: s.hasta } : {}), ...(s.por ? { por: s.por } : {}), ...(esMina(p, s.lado, s.tipo) ? { mina: true } : {}) }); break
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
        for (const u of p.unidades) if (!u.caida && daPorCaido(p, u)) { u.caida = true; u.heridas = 0 }
        p.fase = 'fin'
        const [a, b] = [marcador(p, 0, true).total, marcador(p, 1, true).total]
        anotar(p, null, 'fase', a === b ? `Empate a ${a} PV` : `Gana ${p.bandos[a > b ? 0 : 1].nombre}, ${Math.max(a, b)} a ${Math.min(a, b)}`)
      } else { p.punto++; p.fase = 'iniciativa'; p.pases = 0 }
      break
    }
    case 'nota': anotar(p, s.lado ?? null, s.tipo ?? 'nota', s.texto); break
    case 'usar': {
      const b = p.bandos[s.lado], u = s.unidad ? unidad(p, s.unidad) : null, sube = (k: string) => { b.usosEquipo[k] = (b.usosEquipo[k] ?? 0) + 1 }
      b.pm = Math.max(0, b.pm - s.pm)
      if (s.clase === 'ardid' && !s.deriva) b.ardides.push(s.id)
      sube(`intento:${s.id}:${p.punto}`)
      if (s.elegido) b.elegidos = { ...b.elegidos, [s.id]: s.elegido }
      if (s.opcion) { b.elegidos = { ...b.elegidos, [`${s.id}#${s.k || ''}`]: s.opcion }; sube(`uso:${s.id}#${s.opcion}`) }
      if (s.ata && p.activa) p.activa.atado = s.ata
      if (!s.falla) for (const k of [`uso:${s.cuenta ?? s.id}`, `uso:${s.cuenta ?? s.id}:${p.punto}`, ...(s.vale ? [`uso:${s.vale}`, `uso:${s.vale}:${p.punto}`, `uso:${s.vale}:${s.id}`] : [])]) sube(k)
      if (u) for (const k of [`uso:${s.id}`, `uso:${s.id}:${p.punto}`]) u.usos[k] = (u.usos[k] ?? 0) + 1
      if (p.activa) p.activa.usos = [...(p.activa.usos ?? []), s.id]
      if (s.para && p.asalto) { if (s.asalto || s.dura === 'ahora') p.asalto.usos = [...(p.asalto.usos ?? []), `${s.para}|${s.id}`] }
      else if (p.asalto && u) p.asalto.usos = [...(p.asalto.usos ?? []), `-${u.id}|${s.id}`]
      if (s.para && !(p.asalto && s.asalto)) { const o = unidad(p, s.para); o.efectos = [...o.efectos.filter((e) => e.id !== `a:${s.id}`), { id: `a:${s.id}`, nombre: s.nombre, caduca: s.dura, l: s.lado, ...(s.dura === 'dueno' ? { por: s.unidad } : {}) }] }
      if (s.puntos) (b.puntos ??= {})[s.puntos.id] = Math.max(0, (b.puntos[s.puntos.id] ?? 0) - s.puntos.n)
      if (s.clase !== 'accion') anotar(p, s.lado, 'mando', `${b.nombre} usa ${s.nombre}${u ? ` con ${u.nombre}` : ''} (${s.pm} PM)`)
      if (p.fase === 'gambitos' && s.gambito) { p.pases = 0; p.turno = otro(s.lado) }
      break
    }
    case 'libre': {
      const u = unidad(p, s.unidad), cae = u.caida
      if (cae) {
        u.caida = false; u.heridas = 1
        // Mientras el dueño decidía, un compañero pudo moverse a su sitio: se aparta lo justo para que quepan las dos peanas.
        const r = agenteDe(p, u).peana / 50.8, cabe = (q: Punto) => enTablero({ ...q, r }) && p.unidades.every((o) => { const d = o.id !== u.id && !o.caida && disco(p, o); return !d || distancia(q, d) >= r + d.r - 0.01 }) && !p.terreno.some((z) => clases[z.tipo]?.tapa && distanciaPieza(q, z) < r)
        if (u.pos && !cabe(u.pos)) { const de = u.pos; busca: for (let k = 1; k <= 20; k++) for (let i = 0; i < 16; i++) { const q = { x: de.x + Math.cos(i * 0.3927) * k * 0.15, y: de.y + Math.sin(i * 0.3927) * k * 0.15 }; if (cabe(q)) { u.pos = q; break busca } } }
      }
      if (s.libre.trabarse) u.orden = 'trabar'
      if (s.libre.veta) u.efectos = [...u.efectos.filter((e) => e.id !== `veta:${s.nombre}`), { id: `veta:${s.nombre}`, nombre: s.nombre, veta: s.libre.veta, caduca: 'punto' }]
      p.activa = { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: false, antes: u.orden, libre: { ...s.libre, nombre: s.nombre, previa: p.activa, ...(cae ? { cae } : {}) } }
      if (p.tanda) p.tanda = { ...p.tanda, quedan: p.tanda.quedan - 1, hechos: [...p.tanda.hechos, u.id] }
      break
    }
    case 'tanda': p.tanda = s.tanda.quedan > 0 ? s.tanda : null; break
    case 'finTanda': p.tanda = null; break
    case 'resuelta': p.ofertas = p.ofertas!.slice(1); break
    case 'anuncia': {
      const u = unidad(p, s.unidad)
      if (!ofrecer(p, s.en, otro(u.lado), null, u, s.luego)) return { ...s.luego.reduce(aplicar, p), rev: p.rev }
      break
    }
    // Si nadie está activo, se adelanta al rival ahora mismo.
    case 'siguiente': p.siguiente = { lado: s.lado, unidad: s.unidad, ...(p.activa ? {} : { ya: true }) }; if (!p.activa) p.turno = s.lado; break
    case 'ceder': anotar(p, s.lado, 'activar', `${p.bandos[s.lado].nombre} no activa a nadie en este turno`); p.siguiente = null; avanzarTurno(p, s.lado); break
    case 'anular': { const u = unidad(p, s.unidad); if (p.activa?.unidad === u.id) { u.orden = p.activa.antes ?? u.orden; p.activa = null; u.efectos = [...u.efectos, { id: 'vetado', nombre: 'Antes tiene que ir otro', caduca: 'punto' }]; if (u.hoy) u.hoy.activado = false; anotar(p, u.lado, 'activar', `${u.nombre} no se activa todavía`) } break }
    case 'retocar': if (p.activa) p.activa = { ...p.activa, ...(s.cambio.extra ? { extra: (p.activa.extra ?? 0) + s.cambio.extra } : {}), ...(s.cambio.veta ? { veta: [...(p.activa.veta ?? []), ...s.cambio.veta] } : {}) }; break
    case 'prosigue': return { ...s.luego.reduce((q, x) => (rechazo(q, x) ? q : aplicar(q, x)), p), rev: p.rev }
    case 'elegir': p.bandos[s.lado].elegidos = { ...p.bandos[s.lado].elegidos, [s.id]: s.elegido }; break
    case 'puntos': { const b = p.bandos[s.lado], c = p.equipos[s.lado].contadores?.find((x) => x.id === s.id), n = Math.max(0, Math.min(c?.max ?? 99, (b.puntos?.[s.id] ?? 0) + s.cambio)); (b.puntos ??= {})[s.id] = n; if (s.cambio) anotar(p, s.lado, 'mando', `${s.motivo}: ${s.cambio > 0 ? '+' : '−'}${Math.abs(s.cambio)} de ${c?.nombre ?? s.id} (${n})`); break }
    case 'destino': p.bandos[s.lado].destino = s.dados; break
    case 'gastaPA': if (p.activa && !p.activa.libre) p.activa.pa += s.n; break
    case 'ciega': {
      const u = unidad(p, s.unidad), a = p.activa
      u.efectos = [...u.efectos, { id: 'cegador', nombre: 'No se le puede apuntar', caduca: 'ahora' }]
      if (s.otro && a) { const i = a.hechas.lastIndexOf('disparar'); if (i >= 0) a.hechas = a.hechas.filter((_, k) => k !== i); a.pa = Math.max(0, a.pa - 1); a.armas = a.armas?.slice(0, -1) }
      p.asalto = null
      break
    }
    case 'cupo': p.bandos[s.lado].usosEquipo[`cupo:${s.objeto}`] = s.n; break
  }
  // Si una regla tumba al tirador o al blanco antes de tirar los dados, no hay disparo.
  if (p.asalto?.tipo === 'disparo' && !p.asalto.ataque && !p.asalto.hechos.length && [p.asalto.atacante, p.asalto.blanco].some((id) => id && unidad(p, id).caida)) p.asalto = null
  // La acción gratis se cierra sola en cuanto se hace.
  if (p.activa?.libre && !p.asalto && ['accion', 'mover', 'finAsalto'].includes(s.t) && p.activa.hechas.length >= (p.activa.libre.n ?? 1) && !['disparar', 'combatir'].includes(s.t === 'accion' ? (s.como ?? s.id) : '')) cerrarActivacion(p)
  // Si el agente activo cae, su activación termina en cuanto se resuelva el ataque en curso.
  if (p.activa && !p.asalto && unidad(p, p.activa.unidad).caida) cerrarActivacion(p)
  // Lo que ya no se puede usar deja de estorbar, salvo que haya algo esperando detrás.
  if (p.ofertas?.length && !p.asalto && !p.activa?.libre) p.ofertas = p.fase === 'fin' ? [] : p.ofertas.filter((o) => { const x = usableDe(p, o); return o.luego || (x && !vetoUso(p, x, null, o.contra ? unidad(p, o.contra) : null)) })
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
