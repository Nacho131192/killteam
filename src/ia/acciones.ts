/**
 * Cuánto vale usar algo: una acción de la ficha, un ardid, un objeto, una regla o una granada. No conoce ningún equipo:
 * lee los pasos de cada uso y los traduce a heridas, activaciones, objetivos y mando, con los pesos aprendidos.
 */
import type { Orden, Paso, Uso } from '../tipos'
import { distancia, separacion, type Punto } from '../motor/geometria'
import { normal } from '../motor/reglasArma'
import { conClaves, cumplen } from '../motor/requisitos'
import { alcanceDe, costeTerreno, costeUnica, disco, enemigosEncima, fuenteGranada, lpaDe, otro, paDe, puede, vivas, type Partida, type Unidad } from '../motor/partida'
import { costeRuta } from '../motor/geometria'
import { alcanzable, rutaHasta } from '../motor/proyecciones'
import { afectados, elegibles, media, nombreAccion, opcionesDe, tandables, usables, vetoSitio, vetoUso, type Usable } from '../motor/usos'
import { crearCampo, mirar, type Campo, type FichaIA } from './campo'
import { amenaza, casillas, mejorTiro, planearBase, posicion, type AccionMover, type PasoPlan, type Plan } from './planes'

type Libre = NonNullable<Paso['libre']>
export interface Forma { elegido?: string; opcion?: string; sitio?: Punto; actor?: string; v: number }

/* ───────── tiradas ───────── */
const repartos = new Map<string, number[]>()
/** Probabilidad de cada suma con n dados de k caras. */
function reparto(n: number, k: number) { const id = `${n}/${k}`; let d = repartos.get(id); if (!d) { d = [1]; for (let i = 0; i < n; i++) { const e: number[] = []; d.forEach((q, s) => { for (let c = 1; c <= k; c++) e[s + c] = (e[s + c] ?? 0) + q / k }); d = Array.from(e, (x) => x ?? 0) } repartos.set(id, d) } return d }
/** Lo probable que es superar la tirada previa de una regla. */
function chance(p: Partida, t: NonNullable<Paso['tira']>, u: Unidad | null, rival: Unidad | null): number {
  const m = t.dado.match(/^(\d+)?D([36])$/)
  if (!m) return 0.5
  const n = +(m[1] ?? 1), k = +m[2], suma = (cs?: string[]) => (cs && u ? cs.filter((c) => cumplen(p, u, rival, [c])).length : 0), lpa = rival ? lpaDe(p, rival) : 2
  const pide = (t.con === 'lpa' ? lpa + 1 : t.con === 'lpa-igual' ? lpa : t.con === 'heridas' ? (rival?.heridas ?? 9) + 1 : t.con === 'punto' ? p.punto + 1 : t.con === 'impactar' ? 3 : t.con) - suma(t.mas) + suma(t.menos)
  if (t.alguno) return 1 - (1 - Math.max(0, Math.min(1, (k + 1 - pide) / k))) ** n
  return reparto(n, k).reduce((s, q, v) => s + (v >= pide ? q : 0), 0)
}

/* ───────── lo que vale cada paso ───────── */
const BUENAS = ['ungido', 'inspirada', 'deposito', 'galardon', 'dolor', 'cabreado', 'orador', 'velocidad']
/** Daño fijo o tirado contra alguien, con lo que supone que caiga. */
export function valorHerida(c: Campo, o: FichaIA, n: number): number {
  const cae = Math.max(0, Math.min(1, (n - o.h) / 2 + 0.5))
  return o.valor * (c.w.danoUtil * (Math.min(n, o.h) / o.h) + c.w.danoMata * cae) + cae * (c.w.baja + (o.lista ? c.w.lista : 0))
}
const veA = (c: Campo, a: FichaIA, b: FichaIA) => mirar(c, a.x, a.y, a.r, b.x, b.y, b.r)
/** Cuántos de los míos listos pueden aprovechar una marca en ese enemigo. */
const tiradores = (c: Campo, o: FichaIA, yo?: string) => c.mias.filter((m) => (m.lista || m.id === yo) && (m.tiro.some((w) => w.alcance + m.mov >= Math.hypot(m.x - o.x, m.y - o.y) - m.r - o.r) && (veA(c, m, o).visible || Math.hypot(m.x - o.x, m.y - o.y) < m.mov + 8))).length
function valorPuesto(c: Campo, x: Usable, o: FichaIA, u: Unidad | null): number {
  const g = x.regla, w = c.w, ef = [...(g.efecto ? [g.efecto] : []), ...(g.efectos ?? [])]
  if (o.lado !== c.yo) return ef.length ? w.marca * Math.min(4, x.uso.todos ? tiradores(c, o, u?.id) : u ? 1 : 0) + (g.sufre ? w.estorbo : 0) : g.sufre || !ef.length ? w.estorbo * (o.lista ? 1 : 0.6) + (g.usos2 ? 0.8 : 0) : 0
  const peligro = ef.some((f) => f.en === 'defender') ? amenaza(c, o, o.x, o.y, o.u.orden) * 0.22 * w.proteger : 0, ataca = ef.some((f) => f.en !== 'defender') ? (o.lista ? 1 : 0.35) * 1.1 : 0
  return peligro + ataca + (g.rasgos?.length ? 0.5 : 0) + (g.doble ? (o.lista ? 1.2 : 0.2) : 0) + (g.mov ?? 0) * 0.35 * (o.lista ? 1 : 0.3)
}
/** Lo que gana (o pierde el rival) un marcador puesto ahí. */
export function valorMarca(c: Campo, x: Usable, m: { tipo: string; radio: number }, q: Punto): number {
  const w = c.w, g = x.regla, r = m.radio, cerca = (xs: FichaIA[], d = r) => xs.filter((o) => Math.hypot(o.x - q.x, o.y - q.y) - o.r <= d), meta = Math.min(...c.metas.map((o) => Math.hypot(o.x - q.x, o.y - q.y))), fondo = c.yo === 0 ? q.x : 30 - q.x
  if (m.tipo === 'humo') { const mios = cerca(c.mias, 0.4); return mios.reduce((s, o) => s + amenaza(c, o, o.x, o.y, o.u.orden) * 0.25 * w.humo, 0) - cerca(c.suyas, 0.4).length }
  const explota = [...(g.uso ? [g.uso] : []), ...(g.usos2 ?? [])].some((k) => k.en === 'pisa') || /mina|bomba|cable-trampa|toxina|disrupcion|ap-pex|explosivos/.test(m.tipo)
  // Una mina estorba en el camino del rival hacia un objetivo, no encima de los propios.
  if (explota) return 1.5 * Math.exp(-Math.max(0, meta - 1.5) / 2) + Math.min(...c.suyas.map((o) => Math.hypot(o.x - q.x, o.y - q.y)), 20) * -0.02 - cerca(c.mias, 1.5).length * 1.2
  const t = JSON.stringify([g.efecto, g.efectos, g.aura, g.cerca, g.base, x.uso.haz]), rival = /marca-rival|"aura"|sufre|sinRepetir/.test(t)
  if (rival) return cerca(c.suyas).reduce((s, o) => s + w.sitio * (o.lista ? 1.1 : 0.6), 0) + (g.aura?.control || g.aura?.sufre?.rebaja ? 1.1 * Math.exp(-Math.max(0, meta - r) / 1.5) : 0) + 0.02 * fondo
  if (/"cerca"|"marca:/.test(t) || g.base?.cerca) return cerca(c.mias).reduce((s, o) => s + w.sitio * (o.lista ? 1 : 0.6), 0)
  // Por donde entrarán los que esperan fuera: cuanto más adelante y más cerca de un objetivo, mejor.
  if (c.p.equipos[c.yo].reserva?.marcas?.tipo === m.tipo) return 0.8 + 0.12 * fondo - 0.05 * meta - cerca(c.suyas, 5).length * 0.4
  if (m.tipo === 'nodo') return 1.2 + 1.4 * Math.exp(-meta / 2)
  if (m.tipo === 'portal' || m.tipo === 'brecha') return 0.1
  return 0.5 + cerca(c.mias, Math.max(2, r)).length * 0.15
}
/** Dónde ponerlo: se prueban los sitios con sentido y se queda con el mejor que admita la regla. */
export function mejorSitio(c: Campo, x: Usable, u: Unidad | null): { q: Punto; v: number } | null {
  const m = x.uso.haz?.find((h) => h.marca)?.marca, g = x.uso.elige, f = u && c.mias.find((q) => q.id === u.id), zs: Punto[] = []
  if (g?.sobre === 'enemigo' || (!m && x.uso.haz?.some((h) => h.a === 'cerca' || h.especial === 'acumula'))) zs.push(...c.suyas.map((e) => ({ x: e.x, y: e.y })))
  else {
    zs.push(...c.suyas.map((e) => ({ x: e.x, y: e.y })), ...c.mias.map((e) => ({ x: e.x, y: e.y })), ...c.metas.flatMap((o) => [0, 1.6, 3].flatMap((d) => [{ x: o.x + (c.yo ? d : -d), y: o.y }, { x: o.x + (c.yo ? -d : d), y: o.y }])))
    if (g?.zona) for (let i = 0; i < 40; i++) zs.push({ x: (c.yo ? 30 - (0.6 + (i % 5) * 2.6) : 0.6 + (i % 5) * 2.6), y: 1.5 + ((i / 5) | 0) * 2.7 })
  }
  if (g?.rango && f) for (let k = 0; k < 16; k++) for (const d of [g.rango * 0.55, g.rango * 0.98]) zs.push({ x: f.x + Math.cos(k * 0.3927) * (d + f.r), y: f.y + Math.sin(k * 0.3927) * (d + f.r) })
  let mejor: { q: Punto; v: number } | null = null
  const v0 = m ? (q: Punto) => valorMarca(c, x, m, q) : (q: Punto) => c.suyas.filter((e) => Math.hypot(e.x - q.x, e.y - q.y) - e.r <= 1.5).length - c.mias.filter((e) => Math.hypot(e.x - q.x, e.y - q.y) - e.r <= 1.5).length
  for (const q of zs) { if (vetoSitio(c.p, x, u, q)) continue; const v = v0(q); if (!mejor || v > mejor.v) mejor = { q, v } }
  return mejor
}
/** Valor esperado de usar algo con esas elecciones. */
export function valorUso(c: Campo, x: Usable, u: Unidad | null, q: Omit<Forma, 'v'>, contra: Unidad | null): number {
  const { p, w } = c, ficha = (o?: string | null) => (o ? c.mias.find((k) => k.id === o) ?? c.suyas.find((k) => k.id === o) : undefined), rival = contra ?? (q.elegido ? p.unidades.find((o) => o.id === q.elegido) ?? null : null)
  let v = -(x.uso.cuesta ? x.uso.cuesta.n * w.punto * 0.7 : 0), prob = 1
  for (const h of x.uso.haz ?? []) {
    if (h.opcion && h.opcion !== q.opcion) continue
    if (h.si && u && !cumplen(p, u, contra, h.si, { duda: true })) continue
    if (h.tira) prob *= chance(p, h.tira, u, rival)
    const k = prob * (h.siPrevio ? 0.33 : 1)
    if (h.gasta) v -= h.gasta * 1.6
    if (h.pm) v += h.pm * w.pm * k
    if (h.puntos) v += (h.puntos.n === 'punto' ? p.punto : h.puntos.n === 'medio-comando' ? 3 : media(h.puntos.n)) * w.punto * k
    if (h.sigue && q.elegido) { const f = ficha(q.elegido); v += f ? 1.1 + (mejorTiro(c, f, f.x, f.y, false, 'trabar')?.valor ?? 0) * 0.12 : 0 }
    if (h.controla || h.firme || h.interfiere) { const o = p.objetivos.find((z) => z.id === q.elegido), cerca = (xs: FichaIA[]) => (o ? xs.filter((z) => Math.hypot(z.x - o.x, z.y - o.y) <= 5).length : 0); v += cerca(c.mias) && cerca(c.suyas) ? 3 : cerca(c.mias) ? 0.9 : 0 }
    if (h.impide) v += 3 * k
    if (h.pasa) v += vivas(p, x.lado).filter((o) => o.lista).length < vivas(p, otro(x.lado)).filter((o) => o.lista).length ? 1.3 : -1
    if (h.extra) v += 2.2
    if (h.iniciativa && p.tirada) v += p.tirada[x.lado] < p.tirada[otro(x.lado)] ? 2 : -3
    if (h.cubre) v += 1
    if (h.mira) v += 1.5
    if (h.intercambia && u && q.elegido) { const a = ficha(u.id), b = ficha(q.elegido); if (a && b) v += posicion(c, a, b.x, b.y, u.orden).valor - posicion(c, a, a.x, a.y, u.orden).valor + posicion(c, b, a.x, a.y, b.u.orden).valor - posicion(c, b, b.x, b.y, b.u.orden).valor }
    if (h.marca && q.sitio) v += valorMarca(c, x, h.marca, q.sitio) * k
    if (h.especial) v += especial(c, h, u, q, rival) * k
    if (h.da) v += afectados(p, x, h, { u, elegido: q.elegido }).length * 0.6
    if (h.cupo) v += 0.6
    if (!(h.cura || h.dano || h.ficha || h.lpa || h.mov || h.orden || h.limpia || h.libre || h.pone || h.efecto || h.veta || h.retiene)) continue
    for (const o of afectados(p, x, h, { u, contra, elegido: q.elegido, sitio: q.sitio })) {
      const f = ficha(o.id), mio = o.lado === c.yo, s = mio ? 1 : -1
      if (!f) { if (h.libre && o.caida) v += 2 * k; continue }
      if (h.siEl && !cumplen(p, o, u, h.siEl)) continue
      if ((h.siFicha && !o.fichas[h.siFicha]) || (h.siOrden && o.orden !== h.siOrden)) continue
      const kk = k * (h.cadaUno ? Math.max(0, Math.min(1, (7 - (h.cadaUno.con === 'lpa' ? lpaDe(p, o) + 1 : h.cadaUno.con)) / 6)) : 1), vivo = f.lista || p.activa?.unidad === o.id
      if (h.cura) v += s * kk * (Math.min(f.a.heridas - f.h, h.cura === 'golpe' ? 3 : media(h.cura)) / f.a.heridas) * f.valor * w.cura
      if (h.dano) v -= s * kk * valorHerida(c, f, h.dano === 'golpe' ? 4 : media(h.dano)) * w.dano * (mio ? 1.2 : 1)
      if (h.lpa) v += kk * (h.lpa > 0 ? s : -s) * Math.sign(h.lpa) * (h.lpa > 0 ? w.lpaMas * (vivo ? 1 : x.uso.dura === 'partida' ? 1.2 : 0.35) * (f.a.lpa <= 1 ? 0.7 : 1) : (mio ? w.lpaMas : w.lpaMenos) * (vivo ? 1 : 0.6))
      if (h.mov) v += s * media(h.mov) * 0.35 * (vivo ? 1 : 0.4) * kk
      if (h.ficha) { const n = (h.cambio ?? 1) * (h.apila || !o.fichas[h.ficha] || (h.cambio ?? 1) < 0 ? 1 : 0), buena = BUENAS.includes(h.ficha) || !p.equipos[x.lado].fichas?.find((z) => z.id === h.ficha)?.rival, arde = p.equipos[x.lado].fichas?.some((z) => z.id === h.ficha && z.quema) || h.ficha === 'veneno'; v += (mio === buena ? 1 : -1) * n * (buena ? 0.8 : arde ? 1.5 * w.ficha : w.ficha * (0.4 + 0.25 * Math.min(4, tiradores(c, f, u?.id)))) * kk * (h.ficha === 'orador' && n > 0 ? 1.6 : 1) }
      if (h.pone) v += valorPuesto(c, x, f, u) * kk
      if (h.orden) { const nueva: Orden = h.orden === 'otra' ? (o.orden === 'ocultar' ? 'trabar' : 'ocultar') : h.orden; if (nueva !== o.orden) v += mio ? posicion(c, f, f.x, f.y, nueva).valor - posicion(c, f, f.x, f.y, o.orden).valor : nueva === 'trabar' ? 0.35 * Math.min(4, tiradores(c, f)) : f.lista ? 0.4 : -0.6 }
      if (h.limpia) v += 1.2
      if (h.retiene) v += (f.lista ? 1.5 + f.valor * 0.05 : 0) * kk
      if (h.veta && !mio) v += 1.1 * kk
      if (h.efecto === 'auspex') v += 0.5 * c.suyas.filter((e) => e.oculta && Math.hypot(e.x - f.x, e.y - f.y) - e.r - f.r <= 8).length
      if (h.libre) v += Math.max(0, mejorLibre(c, o, h.libre, h.libre.contra ? (h.libre.contra === 'rival' ? contra?.id : q.elegido) : undefined, h.libre.menos ? contra?.id : undefined)?.v ?? 0) * kk * w.libre
    }
  }
  if (x.uso.tanda) { const t = x.uso.tanda, us = tandables(p, { lado: x.lado, id: x.id, k: x.k, quedan: 9, hechos: [], elegido: q.elegido }), n = Math.min(us.length, t.cuantos === '1D3' ? 2 : t.cuantos === 'tercio' ? 3 : t.cuantos ? Math.round(media(t.cuantos)) : 9); v += us.slice(0, 6).map((o) => Math.max(0, mejorLibre(c, o, t.libre)?.v ?? 0)).sort((a, b) => b - a).slice(0, n).reduce((s, z) => s + z, 0) * w.libre }
  // Las mejoras para todo el punto valen según a cuántos sirvan.
  const g = x.regla, ef = [...(g.efecto ? [g.efecto] : []), ...(g.efectos ?? [])]
  if (x.uso.en === 'gambito' && !x.uso.haz?.some((h) => h.pone || h.marca) && (ef.length || g.rasgos || g.doble || g.aura || g.mueve || g.base?.cerca)) v += Math.min(3.2, c.mias.filter((f) => conClaves(f.a, g.claves)).length * 0.28) * (ef.length && ef.every((f) => f.si?.some((r) => /elegido|junto|marca/.test(r))) ? 0.8 : 1)
  if (x.uso.en === 'revela' && x.uso.opciones) v += 1
  return v
}
function especial(c: Campo, h: Paso, u: Unidad | null, q: Omit<Forma, 'v'>, rival: Unidad | null): number {
  const { p, w } = c, f = rival && c.suyas.find((o) => o.id === rival.id), yo = u && c.mias.find((o) => o.id === u.id)
  switch (h.especial) {
    case 'encarece': return 1.6
    case 'destino': return 2.2
    case 'anula-disparo': return 3
    case 'esgrima': return 2
    case 'masacre': return f ? valorHerida(c, f, 5) : 0
    case 'espejo': return f ? valorHerida(c, f, 4.5) : 0
    case 'acumula': return q.sitio ? p.unidades.reduce((s, o) => { const z = !o.caida && o.pos && distancia(o.pos, q.sitio!) <= 2.6 ? (c.suyas.find((k) => k.id === o.id) ?? c.mias.find((k) => k.id === o.id)) : null, d = Math.max(0, 7 - o.heridas); return z && d ? s + valorHerida(c, z, d) * (o.lado === c.yo ? -1.2 : 1) : s }, 0) : 0
    case 'nodo-pm': return w.pm * Math.min(1, p.objetivos.filter((o) => c.mias.some((m) => distancia(m, o) <= 2.4)).length / 3)
    case 'mancilla': return w.pm
    case 'reanima': return p.marcadores.some((m) => m.tipo === 'reanimacion' && m.lado === c.yo && (!yo || distancia(m, yo) <= 6.6)) ? 5 : 0
    case 'putrida': { const o = c.mias.find((k) => k.id === q.elegido); return o ? (Math.min(5, o.a.heridas - o.h) / o.a.heridas) * o.valor * w.cura : 0 }
    case 'mayal': return yo ? [...c.suyas, ...c.mias].filter((o) => o.id !== yo.id && Math.hypot(o.x - yo.x, o.y - yo.y) - o.r - yo.r <= 2).reduce((s, o) => s + valorHerida(c, o, 4) * (o.lado === c.yo ? -1.2 : 1), 0) : 0
    case 'sinaptico': return p.punto === 1 ? 0.8 : p.punto === 2 ? 0.4 : -0.3
    case 'marca-junto': return h.marca && yo ? 1.2 : 0.4
    case 'tarot': case 'textos': return 0.2
    case 'robados': return 0.4
    // Enterrarse solo compensa si va a salir en mejor sitio: de momento, no lo busca.
    case 'excava': return -2
    default: return 0
  }
}

/** La mejor forma de usarlo ahora, probando a quién, qué opción y dónde. */
export function formas(c: Campo, x: Usable, u: Unidad | null, contra: Unidad | null, tope = 8): Forma[] {
  const { p } = c, ops = opcionesDe(p, x), actores = x.uso.actor && !u ? vivas(p, x.lado).filter((o) => o.pos && !vetoUso(p, x, o, contra)).slice(0, 6) : [u], out: Forma[] = []
  for (const a of actores) {
    const g = x.uso.elige, quienes: (string | undefined)[] = g && g.que !== 'sitio' ? elegibles(p, x, a, contra).slice(0, tope) : [undefined], lugar = g?.que === 'sitio' ? mejorSitio(c, x, a) : null
    if (g?.que === 'sitio' && !lugar) continue
    for (const opcion of ops.length ? ops.map((k) => k.id) : [undefined]) for (const elegido of quienes) {
      const q = { elegido, opcion, sitio: lugar?.q, actor: a?.id }
      out.push({ ...q, v: valorUso(c, x, a, q, contra) + (ops.length > 1 ? c.azar() * 0.01 : 0) })
    }
  }
  return out.sort((m, n) => n.v - m.v)
}

/* ───────── acciones gratis ───────── */
const MUEVE: Record<string, AccionMover> = { reposicionarse: 'reposicionarse', correr: 'correr', cargar: 'cargar', retroceder: 'retroceder' }
/** En la ficha pone «rival»; en la mesa, quién es. */
const concreto = (id?: string) => (id === 'rival' || id === 'elegido' ? undefined : id)
/** La mejor forma de gastar una acción gratis. */
export function mejorLibre(c: Campo, u: Unidad, l: Libre, contra = concreto(l.contra), menos = concreto(l.menos)): { paso: PasoPlan; v: number } | null {
  const viva = c.p.activa?.unidad === u.id && !!c.p.activa.libre, f = c.mias.find((q) => q.id === u.id)
  if (!f) return null
  // Antes de concederla se imagina ya concedida, para que valgan sus excepciones.
  const p: Partida = viva ? c.p : { ...c.p, activa: { unidad: u.id, pa: 0, hechas: [], movido: 0, reaccion: false, antes: u.orden, libre: { ...l, contra, menos, nombre: '', previa: null } } }, orden: Orden = l.trabarse ? 'trabar' : u.orden
  const xs: { paso: PasoPlan; v: number }[] = [], encima = (enemigosEncima(p, u) ?? []).filter((e) => (!contra || e.id === contra) && e.id !== menos), hechas = viva ? c.p.activa!.hechas : [], vale = (id: string) => l.acciones.includes(id) && !(l.distintas && hechas.includes(id))
  if (vale('combatir') && encima.length) { const e = c.suyas.filter((s) => encima.some((o) => o.id === s.id)).sort((a, b) => a.h - b.h)[0]; if (e) xs.push({ paso: { t: 'combatir', blanco: e.id }, v: f.mele.length ? 1.5 + e.valor * 0.25 - (f.h < 5 ? 2 : 0) : -1 }) }
  const re = l.arma ? new RegExp(l.arma) : null, pegado = !!enemigosEncima(p, u)?.length, dispara = l.rasgos?.includes('dispara-trabado')
  if (vale('disparar') && (!pegado || dispara) && orden === 'trabar') { const t = mejorTiro(contra || pegado ? { ...c, suyas: c.suyas.filter((s) => (!contra || s.id === contra) && (!pegado || encima.some((e) => e.id === s.id))), mias: pegado ? [f] : c.mias } : c, f, f.x, f.y, false, orden, (w) => (!re || re.test(normal(w.w.nombre))) && !(l.otraArma && c.p.activa?.armas?.includes(w.w.id))); if (t) xs.push({ paso: { t: 'disparar', arma: t.arma.w.id, blanco: t.blanco.id }, v: t.valor }) }
  if (vale('mision') && p.critica === 'ceniza' && p.objetivos.some((o) => o.marca !== c.yo && Math.hypot(o.x - f.x, o.y - f.y) - f.r - 0.79 <= 1)) xs.push({ paso: { t: 'mision' }, v: 3 })
  const hoy = posicion(c, f, f.x, f.y, orden).valor
  for (const id of l.acciones) {
    const accion = MUEVE[id]
    if (!accion || !vale(id) || (accion === 'retroceder' ? !pegado : pegado && !l.rasgos?.includes('cargar-trabado') && !l.salta) || (accion === 'cargar' && !f.mele.length)) continue
    const tope = Math.min(l.salta ?? l.max ?? 99, l.salta ?? alcanceDe(p, u, accion)), a = alcanzable(p, u, accion, tope)
    if (!a) continue
    const cs: { id: number; v: number }[] = [], salto = tope > 12 ? 11 : 3
    for (let k = 0; k < a.mascara.datos.length; k++) {
      if (!a.mascara.datos[k] || a.coste[k] < 0.6 || (accion === 'cargar' ? a.mascara.datos[k] !== 2 : k % salto !== 0)) continue
      const x = (k % a.mascara.n) * a.mascara.celda, y = ((k / a.mascara.n) | 0) * a.mascara.celda
      if (accion === 'cargar') { const e = c.suyas.filter((s) => Math.hypot(s.x - x, s.y - y) - s.r - f.r <= 1), o = contra ? e.find((s) => s.id === contra) : e[0]; if (o) cs.push({ id: k, v: 1.2 + o.valor * 0.12 - (e.length - 1) * 1.5 - (f.h < 5 ? 1.5 : 0) }) }
      else cs.push({ id: k, v: posicion(c, f, x, y, orden).valor - hoy })
    }
    // El sitio tiene que gustarle también a la regla: se prueba de mejor a peor.
    cs.sort((m, n) => n.v - m.v)
    for (const m of cs.slice(0, l.acaba?.length || l.salta ? 40 : 6)) { if (m.v <= 0.3) break; const r = rutaHasta(p, u, accion, a, m.id); if (r) { xs.push({ paso: { t: 'mover', accion, ruta: r, coste: costeRuta(r) + costeTerreno(p, u, r).extra }, v: m.v }); break } }
  }
  const m = xs.sort((a, b) => b.v - a.v)[0]
  if (!m) return null
  // Con más de una acción por delante, lo que quede también cuenta.
  return !viva && (l.n ?? 1) > 1 && xs[1] ? { ...m, v: m.v + Math.max(0, xs.find((q) => q.paso.t !== m.paso.t)?.v ?? (l.distintas ? 0 : m.v * 0.6)) * 0.8 } : m
}

/* ───────── acciones de la ficha y granadas, dentro de un plan ───────── */
const PROPIA = (x: Usable) => { const g = x.regla; return !x.uso.haz?.some((h) => !h.gasta && !h.ficha) && !!(g.efecto || g.efectos || g.rasgos || g.doble || g.mueve || g.mov || g.lpa) }
const texto = (c: Campo, x: Usable, q: Omit<Forma, 'v'>) => { const o = q.elegido ? c.p.unidades.find((k) => k.id === q.elegido) : null; return `${x.nombre}${o ? ` sobre ${o.nombre}` : ''}` }
/** Añade a los planes de siempre los que usan acciones de la ficha o granadas, solas, antes de lo demás o tras moverse. */
export function conAcciones(c: Campo, f: FichaIA, pa: number, hechas: string[], movidoYa: number, ordenFija: Orden | null, xs: Plan[]): Plan[] {
  const { p } = c, u = f.u, ordenes: Orden[] = ordenFija ? [ordenFija] : ['trabar', 'ocultar'], acciones = usables(p, c.yo).filter((x) => x.uso.en === 'accion' && (!x.agente || x.agente === u.agente)), humo = fuenteGranada(p, u, 'humo'), aturde = fuenteGranada(p, u, 'aturdidora')
  if (!acciones.length && !humo && !aturde) return xs
  // Cuanto más novato, más veces se le olvida lo que sabe hacer.
  if (c.n.usa < 1 && c.azar() > c.n.usa) return xs
  const out = [...xs], base = xs.length ? xs[0].valor - xs[0].ganancia : 0, memo = new Map<string, Plan | undefined>(), pegado = c.suyas.some((e) => Math.hypot(e.x - f.x, e.y - f.y) - e.r - f.r <= 1)
  const luego = (orden: Orden, quedan: number, hizo: string[]): Plan | undefined => { const k = `${orden}${quedan}${hizo.filter((h) => ['disparar', 'combatir', 'reposicionarse', 'cargar', 'correr', 'retroceder', 'mision'].includes(h))}`; if (!memo.has(k)) memo.set(k, planearBase(c, f, quedan, hizo, movidoYa, orden)[0]); return memo.get(k) }
  const mete = (orden: Orden, pasos: PasoPlan[], valor: number, x: number, y: number, por: string, blanco?: string) => out.push({ unidad: f.id, orden, pasos, valor, ganancia: valor - base, destino: { x, y }, motivo: { tipo: 'apoyar', texto: por, blanco } })
  const ruido = (v: number) => v * (1 + (c.azar() - 0.5) * 2 * c.n.ruido)
  let sitios: { a: NonNullable<ReturnType<typeof alcanzable>>; cs: [number, number, number][] } | null = null
  const alcance = () => (sitios ??= (() => { const a = alcanzable(p, u, 'reposicionarse', alcanceDe(p, u, 'reposicionarse')); return a && { a, cs: casillas(c, f, a, 0.35) } })())
  const puedeMover = !pegado && !hechas.some((h) => ['reposicionarse', 'cargar', 'retroceder'].includes(h))
  const mover = (id: number): PasoPlan | null => { const a = alcance()!.a, r = rutaHasta(p, u, 'reposicionarse', a, id); return r ? { t: 'mover', accion: 'reposicionarse', ruta: r, coste: costeRuta(r) + costeTerreno(p, u, r).extra } : null }
  const lpa = paDe(p, u), enActiva = (orden: Orden, pos: Punto | null, mas: string[]): { p: Partida; u: Unidad } => { const v: Unidad = { ...u, orden, ...(pos ? { pos } : {}) }; return { p: { ...p, unidades: p.unidades.map((o) => (o.id === u.id ? v : o)), activa: { ...(p.activa?.unidad === u.id ? p.activa : { unidad: u.id, movido: 0, reaccion: false, antes: u.orden }), hechas: [...hechas, ...mas], pa: Math.max(0, lpa - pa) + mas.length } }, u: v } }
  for (const orden of ordenes) {
    const aqui = enActiva(orden, null, [])
    for (const x of acciones) {
      const cuesta = costeUnica(p, u, x.accion!), id = x.accion!.como ?? nombreAccion(x.accion!)
      if (cuesta > pa) continue
      const veto = vetoUso(aqui.p, x, aqui.u)
      if (!veto && PROPIA(x)) {
        // Una mejora propia vale lo que mejore lo que haga después.
        const q: Partida = { ...aqui.p, activa: p.activa, unidades: aqui.p.unidades.map((o) => (o.id === u.id ? { ...aqui.u, efectos: [...u.efectos, { id: `a:${x.id}`, nombre: x.nombre, caduca: 'propia', l: c.yo }] } : o)) }
        for (const op of opcionesDe(p, x).length ? opcionesDe(p, x).map((o) => o.id) : [undefined]) {
          if (op) q.bandos = p.bandos.map((b, l) => (l === c.yo ? { ...b, elegidos: { ...b.elegidos, [`${x.id}#`]: op } } : b)) as Partida['bandos']
          const d = crearCampo({ ...q }, c.yo, c.n, c.azar), g = d.mias.find((o) => o.id === u.id), m = g && pa - cuesta > 0 ? planearBase(d, g, pa - cuesta, [...hechas, id], movidoYa, orden)[0] : undefined, defensa = [...(x.regla.efecto ? [x.regla.efecto] : []), ...(x.regla.efectos ?? [])].some((e) => e.en === 'defender') ? amenaza(c, f, f.x, f.y, orden) * 0.2 * c.w.proteger : 0
          if (m) mete(orden, [{ t: 'usar', id: x.id, k: x.k, opcion: op, pa: cuesta }, ...m.pasos], m.valor + defensa - 0.1, m.destino.x, m.destino.y, texto(c, x, {}))
        }
        continue
      }
      const m = veto ? undefined : formas(aqui.p === p ? c : { ...c, p: aqui.p }, x, aqui.u, null)[0], aura = x.regla.aura && !x.regla.aura.marca ? c.suyas.filter((e) => Math.hypot(e.x - f.x, e.y - f.y) - e.r - f.r <= x.regla.aura!.radio + 2).length * 0.7 * c.w.estorbo : 0, manto = [x.regla.cerca ?? []].flat().reduce((s, k) => s + (k.marca ? 0 : c.mias.filter((o) => conClaves(o.a, k.claves) && Math.hypot(o.x - f.x, o.y - f.y) - o.r - f.r <= k.radio).length * 0.45 * c.w.proteger), 0)
      const v = m ? ruido(m.v + aura + manto) : 0
      if (m && v > 0.3) {
        const r = pa - cuesta > 0 ? luego(orden, pa - cuesta, [...hechas, id]) : undefined
        mete(orden, [{ t: 'usar', id: x.id, k: x.k, elegido: m.elegido, opcion: m.opcion, sitio: m.sitio, pa: cuesta }, ...(r?.pasos ?? [])], v + (r ? r.valor : posicion(c, f, f.x, f.y, orden).valor), r?.destino.x ?? f.x, r?.destino.y ?? f.y, texto(c, x, m), m.elegido)
      }
      // Si desde aquí no llega a nadie bueno, quizá acercándose sí.
      const g = x.uso.elige, rango = g?.que === 'sitio' ? undefined : g?.rango ?? (x.uso.haz?.some((h) => h.a === 'cerca' && !h.desde) ? x.uso.haz.find((h) => h.a === 'cerca')!.radio : undefined)
      if (!puedeMover || pa < cuesta + 1 || rango === undefined || rango > 9 || !alcance()) continue
      const lejos: Usable = { ...x, uso: { ...x.uso, elige: g && { ...g, rango: undefined, ve: undefined }, si: x.uso.si?.filter((r) => !/^(trabado|cerca|libre)/.test(r)) } as Uso }, todos = g ? (vetoUso(aqui.p, lejos, aqui.u) ? [] : formas({ ...c, p: aqui.p }, lejos, aqui.u, null, 14).filter((q) => q.v > Math.max(0.5, (m?.v ?? 0) + 0.6))) : []
      let top: { id: number; x: number; y: number; v: number; q: Forma | null } | null = null
      for (const [id2, x2, y2] of alcance()!.cs) {
        const q = g ? todos.find((k) => { const o = c.mias.find((z) => z.id === k.elegido) ?? c.suyas.find((z) => z.id === k.elegido); return !!o && Math.hypot(o.x - x2, o.y - y2) - o.r - f.r <= rango && (!g.ve || mirar(c, x2, y2, f.r, o.x, o.y, o.r).visible) }) : null
        const gana = g ? q?.v ?? 0 : valorUso({ ...c, p: enActiva(orden, { x: x2, y: y2 }, []).p, mias: c.mias.map((o) => (o.id === f.id ? { ...o, x: x2, y: y2 } : o)) }, x, { ...aqui.u, pos: { x: x2, y: y2 } }, {}, null)
        if (gana <= 0.5) continue
        const v2 = gana + posicion(c, f, x2, y2, orden).valor
        if (!top || v2 > top.v) top = { id: id2, x: x2, y: y2, v: v2, q: q ?? null }
      }
      if (top) { const t = enActiva(orden, { x: top.x, y: top.y }, ['reposicionarse']), paso = !vetoUso(t.p, x, t.u) && (!top.q || elegibles(t.p, x, t.u).includes(top.q.elegido!)) ? mover(top.id) : null; if (paso) mete(orden, [paso, { t: 'usar', id: x.id, k: x.k, elegido: top.q?.elegido, opcion: top.q?.opcion, pa: cuesta }], ruido(top.v), top.x, top.y, texto(c, x, top.q ?? {}), top.q?.elegido) }
    }
    /* ── granadas de humo y aturdidoras ── */
    if (pegado) continue
    if (aturde && puede(aqui.p, 'aturdidora', 1).ok) {
      const da = (x: number, y: number) => c.suyas.filter((e) => Math.hypot(e.x - x, e.y - y) - e.r - f.r <= 3 && !e.u.efectos.some((k) => k.id === 'aturdido')).reduce((s, e) => s + c.w.aturde * (e.lista ? 1 : 0.45) * (e.oculta ? 0.66 : 0.83) * (e.a.lpa <= 1 ? 0.6 : 1), 0), v = ruido(da(f.x, f.y))
      if (v > 1) { const r = pa > 1 ? luego(orden, pa - 1, [...hechas, 'aturdidora']) : undefined; mete(orden, [{ t: 'granada', tipo: 'aturdidora' }, ...(r?.pasos ?? [])], v + (r ? r.valor : posicion(c, f, f.x, f.y, orden).valor), r?.destino.x ?? f.x, r?.destino.y ?? f.y, 'Lanza una granada aturdidora') }
      if (pa >= 2 && puedeMover && alcance()) { let top: [number, number, number, number] | null = null; for (const [id, x, y] of alcance()!.cs) { const g = da(x, y); if (g > v + 1) { const t = g + posicion(c, f, x, y, orden).valor; if (!top || t > top[3]) top = [id, x, y, t] } } const m = top && mover(top[0]); if (top && m) mete(orden, [m, { t: 'granada', tipo: 'aturdidora' }], ruido(top[3]), top[1], top[2], 'Se acerca y lanza una aturdidora') }
    }
    if (humo && puede(aqui.p, 'granada', 1).ok) {
      let top: { q: Punto; v: number } | null = null
      for (const m of c.mias) { if (m.r > 0.95 || Math.hypot(m.x - f.x, m.y - f.y) - f.r > 6 || c.humos.some((h) => distancia(h, m) + m.r <= 1)) continue; const v = c.mias.filter((o) => Math.hypot(o.x - m.x, o.y - m.y) + o.r <= 1).reduce((s, o) => s + amenaza(c, o, o.x, o.y, o.id === f.id ? orden : o.u.orden) * 0.3 * c.w.humo, 0); if (v > 1.2 && (!top || v > top.v)) top = { q: { x: m.x, y: m.y }, v } }
      if (top) { const r = pa > 1 ? luego(orden, pa - 1, [...hechas, 'granada']) : undefined; mete(orden, [{ t: 'granada', tipo: 'humo', sitio: top.q }, ...(r?.pasos ?? [])], ruido(top.v) + (r ? r.valor : posicion(c, f, f.x, f.y, orden).valor), r?.destino.x ?? f.x, r?.destino.y ?? f.y, 'Cubre a los suyos con humo') }
    }
  }
  return out.sort((a, b) => b.valor - a.valor).slice(0, 4)
}
/** Quiénes reciben la aturdidora desde donde está. */
export const alcanzaAturdidora = (p: Partida, u: Unidad) => { const d = disco(p, u); return d ? vivas(p, otro(u.lado)).filter((e) => { const x = disco(p, e); return x && separacion(d, x) <= 3 }) : [] }

