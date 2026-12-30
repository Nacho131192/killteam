/**
 * Asaltos: disparos y combates en curso. Viven dentro de la partida, así que sobreviven a una recarga,
 * se deshacen con ella y los ven a la vez los dos jugadores de una sala.
 */
import type { Arma, Efecto, Lado } from '../tipos'
import { ajustarImpactar, contarDefensa, danosPorDado, guardarAtaque, repartirDefensa, reservaDefensa, tirar, tirarAtaque, type Azar, type Dado, type OpcionesDefensa } from './dados'
import type { Lucha } from './combate'
import { evaluarVision, separacion, type Vision } from './geometria'
import { interpretarReglas, normal, type Reglas } from './reglasArma'
import { agenteDe, armasDe, clases, disco, enemigosEncima, escaneado, objetosDisponibles, otro, penalizaImpactar, tieneRegla, unidad, vivas, type Partida, type Unidad } from './partida'

export interface Condiciones { cubierto: boolean; ofuscado: boolean; mejorada: false | 'extra' | 'critica'; mod: number; defensa: number }
export interface Repeticiones { usada: boolean; sueltas: number }
export interface Resistencia { finales: number[]; tiradas: (number | null)[]; total: number }
export interface AsaltoDisparo {
  tipo: 'disparo'
  atacante: string
  arma: string
  blanco: string | null
  primario: { id: string; cubierto: boolean; ofuscado: boolean } | null
  hechos: string[]
  cond: Condiciones
  activas: Record<string, boolean>
  extras: string[]
  manual: boolean
  ataque: Dado[] | null
  defensa: Dado[] | null
  repA: Repeticiones
  repD: Repeticiones
  resistencia: Resistencia | null
  ajuste: number
  calor: { valor: number; dano: number } | null
  movido: number
  /** La IA ya ha decidido sus repeticiones y espera a la persona */
  listoA?: boolean
  listoD?: boolean
}
export interface AsaltoLucha {
  tipo: 'lucha'
  atacante: string
  blanco: string
  armas: [string, string]
  apoyo: [number, number]
  quita: Record<string, boolean>
  manual: boolean
  dados: [Dado[] | null, Dado[] | null]
  rep: [Repeticiones, Repeticiones]
  lucha: Lucha | null
  cronica: string[]
  movido: number
  listos?: [boolean, boolean]
}
export type Asalto = AsaltoDisparo | AsaltoLucha
export const sinRepetir = (): Repeticiones => ({ usada: false, sueltas: 0 })

export interface Mejora { id: string; nombre: string; efecto: Efecto }
/** Ardides en juego, gambitos y equipo que pueden afectar a una tirada. */
export function mejorasDe(p: Partida, u: Unidad, en: Efecto['en']): Mejora[] {
  const b = p.bandos[u.lado], e = p.equipos[u.lado], ms: Mejora[] = []
  const meter = (id: string, nombre: string, ef?: Efecto) => { if (ef && ef.en === en) ms.push({ id, nombre, efecto: ef }) }
  e.gambitos?.opciones.forEach((g) => { if (b.gambitos.includes(g.id) || u.efectos.some((x) => x.id === `g-${g.id}`)) meter(g.id, g.nombre, g.efecto) })
  e.ardides.forEach((a) => { if (b.ardides.includes(a.id)) meter(a.id, a.nombre, a.efecto) })
  objetosDisponibles(e).forEach((o) => { if (b.equipo.includes(o.id)) meter(o.id, o.nombre, o.efecto) })
  agenteDe(p, u).habilidades.forEach((h) => meter(h.nombre, h.nombre, h.efecto))
  return ms
}
export const sirve = (m: Mejora, a: Arma) => (!m.efecto.tipo || m.efecto.tipo === a.tipo) && (!m.efecto.arma || new RegExp(m.efecto.arma, 'i').test(normal(a.nombre)) || new RegExp(m.efecto.arma, 'i').test(a.nombre))

export function visionDe(p: Partida, yo: Unidad, u: Unidad): Vision | null {
  const a = disco(p, yo), b = disco(p, u)
  if (p.modo === 'mesa' || !a || !b) return null
  return evaluarVision(a, b, p.terreno, clases, p.marcadores.filter((m) => m.tipo === 'humo'), p.marcadores.filter((m) => m.tipo === 'moscas' && m.lado === u.lado))
}
/** Motivo por el que un arma no puede usarse ahora, o null. */
export function vetoArma(p: Partida, yo: Unidad, w: Arma): string | null {
  const r = interpretarReglas(w.reglas), a = p.activa
  if (yo.orden === 'ocultar' && !r.silenciosa) return 'Oculto: solo armas Silenciosas'
  if (r.limitada && (yo.usos[w.id] ?? 0) >= r.limitada) return 'Agotada'
  if (r.pesada && a?.hechas.some((h) => ['reposicionarse', 'correr', 'retroceder', 'cargar'].includes(h) && normal(h) !== r.pesada)) return 'Pesada: ya se ha movido'
  return null
}
/** Motivo por el que un enemigo no es blanco válido, o null. En mesa física no se sabe. */
export function vetoBlanco(p: Partida, yo: Unidad, w: Arma, u: Unidad): string | null {
  const x = visionDe(p, yo, u), r = interpretarReglas(w.reglas)
  if (!x) return null
  if (r.alcance && x.distancia > r.alcance) return `Fuera de alcance (${x.distancia.toFixed(1)}")`
  if (!x.visible) return 'No se le ve'
  if (u.orden === 'ocultar' && x.cubierto && r.buscadora !== 'todo' && !x.altura) return 'Oculto y a cubierto'
  const d = disco(p, u)!
  if (vivas(p, yo.lado).some((m) => { const o = m.id !== yo.id && disco(p, m); return o && separacion(o, d) <= 1 })) return 'Tiene encima a un amigo tuyo'
  return null
}
/** Situación de partida: lo medible se activa solo; el resto lo decide la mesa. */
export function prepararDisparo(p: Partida, yo: Unidad, w: Arma, u: Unidad, previo?: Pick<AsaltoDisparo, 'primario' | 'cond'>): Pick<AsaltoDisparo, 'cond' | 'activas' | 'extras'> {
  const x = visionDe(p, yo, u), area = previo?.primario && interpretarReglas(w.reglas).area ? previo.primario : null
  const cond: Condiciones = {
    cubierto: area ? area.cubierto : !!x?.cubierto, ofuscado: !escaneado(p, u) && (area ? area.ofuscado : !!x?.ofuscado && !x.cubierto),
    mejorada: x?.altura && u.orden === 'ocultar' && x.cubierto ? 'extra' : false, mod: previo?.cond.mod ?? 0, defensa: 0,
  }
  const activas: Record<string, boolean> = {}, movido = p.activa?.movido ?? 0
  for (const m of mejorasDe(p, yo, 'disparar').filter((q) => sirve(q, w))) {
    const c = normal(m.efecto.condicion ?? ''), d = x?.distancia
    const barrer = /marcador/.test(c) && p.marcadores.some((k) => k.tipo === 'barrer' && k.lado === yo.lado && [yo, u].every((q) => { const o = disco(p, q); return o && Math.hypot(o.x - k.x, o.y - k.y) - o.r <= 5 }))
    activas[m.id] = !c || (d !== undefined && ((/a 3" o menos/.test(c) && d <= 3) || (/mas de 6"/.test(c) && d > 6))) || (/movido mas de 3/.test(c) && movido <= 3 && p.modo === 'tablero') || (/sin cobertura/.test(c) && ((!!x && !x.cubierto) || escaneado(p, u))) || barrer
  }
  for (const m of mejorasDe(p, u, 'defender')) activas[`d-${m.id}`] = !m.efecto.condicion || (/a cubierto/.test(normal(m.efecto.condicion)) && !!x?.cubierto)
  return { cond, activas, extras: x?.altura && u.orden === 'trabar' ? ['Certera 1'] : [] }
}
export const resistenciaDe = (p: Partida, u: Unidad): 'tirar' | 'seguro' | null => (!tieneRegla(p, u.lado, /^asquerosamente resistente/) ? null : p.bandos[u.lado].ardides.includes('robustez-enfermiza') ? 'seguro' : 'tirar')

/** Todo lo que se deduce de un disparo según lo que ya se haya tirado. */
export function calcularDisparo(p: Partida, a: AsaltoDisparo) {
  const yo = unidad(p, a.atacante), ag = agenteDe(p, yo), arma = [...armasDe(p, yo), ...ag.armas, ...objetosDisponibles(p.equipos[yo.lado]).flatMap((o) => o.armas ?? [])].find((w) => w.id === a.arma)!
  const obj = a.blanco ? unidad(p, a.blanco) : null, agObj = obj && agenteDe(p, obj)
  const mias = mejorasDe(p, yo, 'disparar').filter((m) => sirve(m, arma)), suyas = obj ? mejorasDe(p, obj, 'defender') : [], vigentes = suyas.filter((m) => a.activas[`d-${m.id}`])
  const reglas: Reglas = interpretarReglas([...arma.reglas, ...mias.filter((m) => a.activas[m.id]).flatMap((m) => m.efecto.reglas ?? []), ...a.extras])
  const granadero = /^granada (de plaga|perforante)/.test(normal(arma.nombre)) && ag.habilidades.some((h) => /^granadero/.test(normal(h.nombre)))
  const toxica = !!obj?.fichas.veneno && (reglas.toxica || (granadero && /plaga/.test(normal(arma.nombre))))
  const impactar = ajustarImpactar(arma.impactar, (penalizaImpactar(p, yo) ? 1 : 0) + a.cond.mod - (granadero ? 1 : 0))
  const dano: [number, number] = [arma.dano[0] + (toxica ? 1 : 0), arma.dano[1] + (toxica ? 1 : 0)]
  const camuflaje = !!agObj?.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre)))
  const od: OpcionesDefensa = { salvacion: agObj?.salv ?? 4, critico: agObj?.habilidades.some((h) => /^fortaleza repugnante/.test(normal(h.nombre))) ? 5 : 6, cobertura: a.cond.cubierto, mejorada: a.cond.mejorada || (camuflaje && a.cond.cubierto ? 'extra' : false) }
  const rd = camuflaje ? { ...reglas, saturacion: false } : reglas
  const guardado = a.ataque && guardarAtaque(a.ataque, impactar, reglas, a.cond.ofuscado)
  const reserva = guardado && reservaDefensa(rd, guardado.exitos, od, 3 + a.cond.defensa)
  const nDef = reserva ? Math.max(0, reserva.total - reserva.guardados) : 0
  const exDef = a.defensa && reserva ? contarDefensa(a.defensa, od, reserva) : null
  const reparto = guardado && exDef ? repartirDefensa(guardado.exitos, exDef, dano) : null
  const devasta = guardado && reglas.devastadora ? guardado.exitos.criticos * reglas.devastadora : 0
  const aguante = vigentes.reduce((s, m) => s + (m.efecto.aguante ?? 0), 0)
  const porDado = reparto ? danosPorDado(reparto, dano) : []
  if (aguante && reparto) { const i = porDado.findIndex((n, k) => k >= reparto.criticos && n >= 3); if (i >= 0) porDado[i] -= aguante }
  const bruto = porDado.reduce((s, x) => s + x, 0), modo = obj ? resistenciaDe(p, obj) : null
  const faltaResistir = !!modo && !a.resistencia && porDado.some((x) => x >= 3)
  return {
    yo, arma, obj, agObj, mias, suyas, reglas, impactar, dano, od, rd, camuflaje, guardado, reserva, nDef, exDef, reparto, devasta, porDado, bruto, modo, faltaResistir, aguante,
    repDef: vigentes.reduce((s, m) => s + (m.efecto.repetirDefensa ?? 0), 0),
    total: Math.max(0, (a.resistencia ? a.resistencia.total : bruto) + devasta + a.ajuste),
  }
}
export type Calculo = ReturnType<typeof calcularDisparo>

/** Simula la tirada para orientar: daño medio y probabilidad de incapacitar. No cambia nada en juego. */
export function pronosticar(p: Partida, a: AsaltoDisparo, n = 500, azar: Azar = Math.random) {
  let suma = 0, bajas = 0
  const c = calcularDisparo(p, a)
  if (!c.obj) return null
  for (let i = 0; i < n; i++) {
    let at = tirarAtaque(c.arma.ataques, c.reglas, azar)
    // Repeticiones con criterio sencillo: se repiten los fallos que la regla permita.
    const fallos = at.map((d, k) => (d.valor !== null && d.valor < c.impactar ? k : -1)).filter((k) => k >= 0)
    let repite: number[] = c.reglas.implacable ? fallos : []
    if (!repite.length && c.reglas.incesante && fallos.length) { const v = fallos.map((k) => at[k].valor!), comun = [...v].sort((x, y) => v.filter((q) => q === y).length - v.filter((q) => q === x).length)[0]; repite = fallos.filter((k) => at[k].valor === comun) }
    else if (!repite.length && c.reglas.equilibrada) repite = fallos.slice(0, 1)
    if (repite.length) at = at.map((d, k) => (repite.includes(k) ? tirar(1, azar)[0] : d))
    const g = guardarAtaque(at, c.impactar, c.reglas, a.cond.ofuscado), r = reservaDefensa(c.rd, g.exitos, c.od, 3 + a.cond.defensa)
    const e = contarDefensa(tirar(Math.max(0, r.total - r.guardados), azar), c.od, r), q = repartirDefensa(g.exitos, e, c.dano)
    let t = danosPorDado(q, c.dano).reduce((s, x) => s + (c.modo && x >= 3 ? (c.modo === 'seguro' || azar() >= 0.5 ? x - 1 : x) : x), 0)
    if (c.aguante && q.normales && c.dano[0] >= 3) t -= c.aguante
    t += c.reglas.devastadora * g.exitos.criticos
    suma += t
    if (t >= c.obj.heridas) bajas++
  }
  return { medio: suma / n, baja: bajas / n }
}
/** Blancos secundarios que alcanzan Área o Ráfaga desde el primario. */
export function secundarios(p: Partida, a: AsaltoDisparo): Unidad[] {
  const yo = unidad(p, a.atacante), c = calcularDisparo(p, a), r = interpretarReglas(c.arma.reglas), prim = a.primario && disco(p, unidad(p, a.primario.id))
  return p.unidades.filter((u) => !u.caida && u.id !== yo.id && !a.hechos.includes(u.id) && u.id !== a.primario?.id && (r.area ? true : u.lado !== yo.lado)).filter((u) => {
    if (p.modo === 'mesa') return true
    const d = disco(p, u)
    return !!prim && !!d && separacion(prim, d) <= (r.area ?? r.rafaga ?? 0) && (r.area ? true : !vetoBlanco(p, yo, c.arma, u))
  })
}

/** Amigos que tienen encima a ese enemigo y a ningún otro. */
export const apoyosDe = (p: Partida, de: Unidad, contra: Unidad) => (p.modo === 'mesa' ? 0 : vivas(p, de.lado).filter((u) => { const a = disco(p, u), b = disco(p, contra); return u.id !== de.id && a && b && separacion(a, b) <= 1 && (enemigosEncima(p, u)?.length ?? 0) === 1 }).length)
export function calcularLucha(p: Partida, a: AsaltoLucha, i: 0 | 1) {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)], u = par[i], rival = par[1 - i], w = armasDe(p, u).find((x) => x.id === a.armas[i]) ?? agenteDe(p, u).armas.find((x) => x.tipo === 'cuerpo')!
  const todas = mejorasDe(p, u, 'combatir').filter((m) => sirve(m, w))
  // Lentos y mortíferos también vale en combate, y siempre al contraatacar.
  if (p.bandos[u.lado].ardides.includes('lentos-y-mortiferos')) todas.push({ id: 'lentos', nombre: 'Lentos y mortíferos', efecto: { en: 'combatir', reglas: ['Incesante'], condicion: i ? 'Siempre al contraatacar' : 'No se ha movido más de 3"' } })
  const on = todas.filter((m) => !(a.quita[`${i}-${m.id}`] ?? (m.id === 'lentos' && i === 0 && a.movido > 3)))
  const reglas = interpretarReglas([...w.reglas, ...on.flatMap((m) => m.efecto.reglas ?? [])]), tox = reglas.toxica && rival.fichas.veneno ? 1 : 0, ayuda = a.apoyo[i] + apoyosDe(p, u, rival)
  return {
    u, w, reglas, todas, on, ayuda,
    ataques: Math.max(w.ataques, Math.min(4, w.ataques + on.reduce((s, m) => s + (m.efecto.ataques ?? 0), 0))),
    dano: [w.dano[0] + tox, w.dano[1] + tox] as [number, number],
    impactar: ajustarImpactar(w.impactar, (penalizaImpactar(p, u) ? 1 : 0) - ayuda),
  }
}
export const ladoDe = (p: Partida, id: string): Lado => unidad(p, id).lado
export const rivalDe = (p: Partida, id: string): Lado => otro(ladoDe(p, id))
