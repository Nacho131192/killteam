/** Cómo decide la IA sobre ardides y objetos: imagina la mesa con y sin ellos y se queda con lo que más gana. */
import type { Lado, Uso } from '../tipos'
import { calcularDisparo, calcularLucha, type Asalto, type AsaltoDisparo, type AsaltoLucha } from '../motor/asalto'
import { guardarAtaque, type Azar } from '../motor/dados'
import { agenteDe, alcanceDe, aplicar, costeTerreno, enemigosEncima, listas, lpaDe, otro, rechazo, unidad, vivas, type Partida, type Suceso, type Unidad } from '../motor/partida'
import { costeRuta } from '../motor/geometria'
import { alcanzable, rutaHasta } from '../motor/proyecciones'
import { conClaves } from '../motor/requisitos'
import { afectados, costeUso, elegibles, opcionesDe, resolverOferta, tandables, usable, usableDe, usables, usar, usosAsalto, vetoUso, type Usable } from '../motor/usos'
import { crearCampo, type Campo } from './campo'
import { mejorTiro, planear, posicion, type AccionMover, type PasoPlan } from './planes'
import type { Ajuste } from './niveles'

const media = () => 0.5
/** Lo que le importa a la IA de un vistazo: heridas, LPA, fichas, posición relativa y mando. */
export function notaMesa(p: Partida, yo: Lado): number {
  const bando = (l: Lado) => vivas(p, l).reduce((s, u) => {
    const a = agenteDe(p, u), base = 5 + a.heridas * 0.45 + a.lpa * 1.2, malas = Object.entries(u.fichas).reduce((n, [k, v]) => n + (['veneno', 'inmolacion', 'llamarada', 'cruzado', 'empapado', 'telemetrico', 'irradiado'].includes(k) ? -1.1 * Math.min(2, v) : ['ungido', 'inspirada', 'deposito', 'galardon'].includes(k) ? 1.3 : 0), 0)
    const ef = u.efectos.reduce((n, e) => n + (e.id.startsWith('a:') || e.id.startsWith('g-') ? 1.1 : 0) + (e.mov ?? 0) * 0.35 - (e.veta?.length ? 1.2 : 0) - (e.espera ?? 0) * 0.7, 0)
    return s + base * (0.5 + 0.5 * (u.heridas / a.heridas)) + (lpaDe(p, u) - a.lpa) * (u.lista ? 2.6 : 1.3) + malas + ef
  }, 0) + p.bandos[l].pm * 0.95
  return bando(yo) - bando(otro(yo))
}
/** Aplica sucesos sobre una copia sin exigir que todos encajen. */
const imagina = (p: Partida, xs: Suceso[]) => xs.reduce((q, s) => ((s.t === 'dano' && unidad(q, s.unidad).caida) || rechazo(q, s) ? q : aplicar(q, s)), p)
interface Opcion { q: { elegido?: string | null; opcion?: string; actor?: string; sitio?: { x: number; y: number } }; v: number }
/** Todas las formas sensatas de usar algo, con lo que se gana en cada una. */
function formas(c: Campo, x: Usable, u: Unidad | null, contra: Unidad | null): Opcion[] {
  const { p, yo } = c, base = notaMesa(p, yo), ops = opcionesDe(p, x), actores = x.uso.actor && !u ? vivas(p, x.lado).filter((o) => o.pos && !vetoUso(p, x, o)).slice(0, 6) : [u], out: Opcion[] = []
  for (const a of actores) {
    const g = x.uso.elige, quienes: (string | null)[] = g && g.que !== 'sitio' ? elegibles(p, x, a, contra).slice(0, 8) : [null]
    for (const o of ops.length ? ops.map((k) => k.id) : [undefined]) for (const e of quienes) {
      const sitio = g?.que === 'sitio' ? dondeMarca(c, x) : undefined, q = { elegido: e, opcion: o, actor: a?.id, sitio }, xs = usar(p, x, { u: a, contra, ...q }, media).sucesos
      // Lo que abre otra acción se valora aparte: aquí solo cuenta lo inmediato.
      const v = notaMesa(imagina(p, xs.filter((s) => !['libre', 'tanda', 'siguiente', 'ceder', 'asalto', 'gambito'].includes(s.t))), yo) - base
      out.push({ q, v: v + extra(c, x, a, e, o, contra) })
    }
  }
  return out.sort((m, n) => n.v - m.v)
}
/** Dónde poner un marcador: junto a los suyos si protege, junto al rival si estorba. */
function dondeMarca(c: Campo, x: Usable) {
  const m = x.uso.haz?.find((h) => h.marca)?.marca, contraRival = m?.tipo === 'gas' || /marca-rival/.test(JSON.stringify(x.regla)), grupo = contraRival ? c.suyas : c.mias, r = m?.radio ?? 3
  const mejor = [...grupo].sort((a, b) => cuenta(b) - cuenta(a))[0]
  function cuenta(f: { x: number; y: number }) { const n = (xs: Campo['mias']) => xs.filter((o) => Math.hypot(o.x - f.x, o.y - f.y) - o.r <= r).length; return contraRival ? n(c.suyas) - n(c.mias) * 1.2 : n(c.mias) }
  return mejor ? { x: mejor.x, y: mejor.y } : { x: 15, y: 11 }
}
/** Lo que no se ve en la mesa al momento: acciones gratis, adelantarse, controlar un marcador o una mejora para todo el comando. */
function extra(c: Campo, x: Usable, u: Unidad | null, elegido: string | null, opcion: string | undefined, contra: Unidad | null): number {
  const { p } = c, g = x.regla, ef = [...(g.efecto ? [g.efecto] : []), ...(g.efectos ?? [])]
  let v = 0
  for (const h of x.uso.haz ?? []) {
    if (h.opcion && h.opcion !== opcion) continue
    if (h.libre) { const quien = h.a === 'elegido' ? p.unidades.find((o) => o.id === elegido) : u; if (quien) v += Math.max(0, mejorLibre(c, quien, h.libre.acciones, h.libre.max, h.libre.contra ? (h.libre.contra === 'rival' ? contra?.id : elegido) ?? undefined : undefined)?.v ?? 0) }
    if (h.sigue && elegido) { const f = c.mias.find((q) => q.id === elegido); v += f ? 1.1 + (mejorTiro(c, f, f.x, f.y, false, 'trabar')?.valor ?? 0) * 0.12 : 0 }
    if (h.controla || h.firme || h.interfiere) { const o = p.objetivos.find((k) => k.id === elegido); if (o) { const cerca = (xs: Campo['mias']) => xs.filter((q) => Math.hypot(q.x - o.x, q.y - o.y) <= 5).length; v += cerca(c.mias) && cerca(c.suyas) ? 3 : cerca(c.mias) ? 0.9 : 0 } }
    if (h.impide) v += 2.4 * (h.tira?.con === 'lpa' ? 0.5 : 0.8)
    if (h.pasa) v += listas(p, x.lado).length < listas(p, otro(x.lado)).length ? 1.3 : -1
    if (h.extra) v += 2.2
    if (h.iniciativa && p.tirada) v += p.tirada[x.lado] < p.tirada[otro(x.lado)] ? 2 : -3
    if (h.especial === 'encarece') v += 1.6
    if (h.especial === 'destino') v += 2.2
    if (h.especial === 'anula-disparo') v += 3
    if (h.da) v += afectados(p, x, h, { u }).length * 0.6
  }
  if (x.uso.tanda) { const us = tandables(p, { lado: x.lado, id: x.id, k: x.k, quedan: 9, hechos: [], elegido: elegido ?? undefined }), n = Math.min(us.length, x.uso.tanda.cuantos === '1D3' ? 2 : x.uso.tanda.cuantos ? 3 : 9); v += us.slice(0, 6).map((o) => Math.max(0, mejorLibre(c, o, x.uso.tanda!.libre.acciones, x.uso.tanda!.libre.max)?.v ?? 0)).sort((a, b) => b - a).slice(0, n).reduce((s, k) => s + k, 0) }
  // Las mejoras para todo el punto valen según a cuántos sirvan.
  if (x.uso.en === 'gambito' && (ef.length || g.rasgos || g.doble || g.aura || g.mueve)) { const n = c.mias.filter((f) => conClaves(f.a, g.claves)).length; v += Math.min(3.2, n * 0.28) * (ef.every((f) => f.si?.some((r) => /elegido|junto|marca/.test(r))) ? 0.8 : 1) }
  return v
}
const ALCANCE: Record<string, AccionMover> = { reposicionarse: 'reposicionarse', correr: 'correr', cargar: 'cargar', retroceder: 'retroceder' }
/** La mejor forma de gastar una acción gratis. */
export function mejorLibre(c: Campo, u: Unidad, acciones: string[], max?: number, contra?: string): { paso: PasoPlan; v: number } | null {
  const { p } = c, f = c.mias.find((q) => q.id === u.id)
  if (!f) return null
  const xs: { paso: PasoPlan; v: number }[] = [], encima = enemigosEncima(p, u) ?? []
  if (acciones.includes('combatir') && encima.length) { const e = c.suyas.filter((s) => encima.some((o) => o.id === s.id) && (!contra || s.id === contra)).sort((a, b) => a.h - b.h)[0]; if (e) xs.push({ paso: { t: 'combatir', blanco: e.id }, v: f.mele.length ? 1.5 + e.valor * 0.25 - (f.h < 5 ? 2 : 0) : -1 }) }
  if (acciones.includes('disparar') && !encima.length) { const t = mejorTiro(contra ? { ...c, suyas: c.suyas.filter((s) => s.id === contra) } : c, f, f.x, f.y, false, 'trabar'); if (t) xs.push({ paso: { t: 'disparar', arma: t.arma.w.id, blanco: t.blanco.id }, v: t.valor }) }
  if (acciones.includes('mision') && p.critica === 'ceniza' && p.objetivos.some((o) => o.marca !== c.yo && Math.hypot(o.x - f.x, o.y - f.y) - f.r - 0.79 <= 1)) xs.push({ paso: { t: 'mision' }, v: 3 })
  const hoy = posicion(c, f, f.x, f.y, u.orden).valor
  for (const id of acciones) {
    const accion = ALCANCE[id]
    if (!accion || (accion === 'retroceder') !== encima.length > 0) continue
    const a = alcanzable(p, u, accion, Math.min(max ?? 99, alcanceDe(p, u, accion)))
    if (!a) continue
    let mejor: { id: number; v: number } | null = null
    for (let k = 0; k < a.mascara.datos.length; k += 1) {
      if (!a.mascara.datos[k] || a.coste[k] < 0.6 || (k % 3 && accion !== 'cargar')) continue
      const x = (k % a.mascara.n) * a.mascara.celda, y = ((k / a.mascara.n) | 0) * a.mascara.celda
      if (accion === 'cargar' && a.mascara.datos[k] !== 2) continue
      const v = accion === 'cargar' ? 1.2 + (f.mele.length ? 1 : -2) + (contra ? 0 : 0) : posicion(c, f, x, y, u.orden).valor - hoy
      if (!mejor || v > mejor.v) mejor = { id: k, v }
    }
    if (mejor && mejor.v > 0.3) { const r = rutaHasta(p, u, accion, a, mejor.id); if (r) xs.push({ paso: { t: 'mover', accion, ruta: r, coste: costeRuta(r) + costeTerreno(p, u, r).extra }, v: mejor.v }) }
  }
  return xs.sort((m, n) => n.v - m.v)[0] ?? null
}

/* ───────── cuándo lo usa ───────── */
const umbral = (p: Partida, x: Usable, u: Unidad | null) => (costeUso(p, x, u) ? 0.35 : 0.05)
/** Lo que está pendiente de su decisión. */
export function decidirOferta(p: Partida, yo: Lado, n: Ajuste, azar: Azar): Suceso[] {
  const o = p.ofertas![0], x = usableDe(p, o), u = o.unidad ? unidad(p, o.unidad) : null, contra = o.contra ? unidad(p, o.contra) : null
  if (!x || vetoUso(p, x, null, contra)) return resolverOferta(p, false, {}, azar)
  if (x.uso.fijo) { const e = x.uso.elige ? elegibles(p, x, u, contra).sort((a, b) => (p.unidades.find((k) => k.id === a)?.heridas ?? 0) - (p.unidades.find((k) => k.id === b)?.heridas ?? 0))[0] : null; return resolverOferta(p, !x.uso.elige || !!e, { elegido: e, opcion: opcionesDe(p, x)[0]?.id }, azar) }
  if (!n.ardides) return resolverOferta(p, false, {}, azar)
  const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), m = formas(c, x, u, contra)[0], va = !!m && m.v > umbral(p, x, u)
  return resolverOferta(p, va, va ? m.q : {}, azar)
}
/** En una tanda, mueve a quien más gana y termina cuando ya nadie mejora. */
export function decidirTanda(p: Partida, yo: Lado, n: Ajuste, azar: Azar): Suceso[] {
  const t = p.tanda!, x = usable(p, t.lado, t.id, t.k)!, us = tandables(p, t), l = x.uso.tanda!.libre
  if (l.acciones.includes('orden')) {
    const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), m = us.map((u) => { const f = c.mias.find((q) => q.id === u.id), v = f ? posicion(c, f, f.x, f.y, u.orden === 'ocultar' ? 'trabar' : 'ocultar').valor - posicion(c, f, f.x, f.y, u.orden).valor : 0; return { u, v } }).sort((a, b) => b.v - a.v)[0]
    return m && m.v > 0.4 ? [{ t: 'orden', unidad: m.u.id, orden: m.u.orden === 'ocultar' ? 'trabar' : 'ocultar' }, { t: 'tanda', tanda: { ...t, quedan: t.quedan - 1, hechos: [...t.hechos, m.u.id] } }] : [{ t: 'finTanda' }]
  }
  const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), m = us.map((u) => ({ u, v: mejorLibre(c, u, l.acciones, l.max)?.v ?? 0 })).sort((a, b) => b.v - a.v)[0]
  return m && m.v > 0.4 ? [{ t: 'libre', unidad: m.u.id, libre: l, nombre: x.nombre }] : [{ t: 'finTanda' }]
}
/** Qué hace con la acción gratis que tiene entre manos. */
export function pasoLibre(p: Partida, yo: Lado, n: Ajuste, azar: Azar): PasoPlan | null {
  const l = p.activa!.libre!, u = unidad(p, p.activa!.unidad), m = mejorLibre(crearCampo(p, yo, { ...n, ruido: 0 }, azar), u, l.acciones, l.max, l.contra)
  return m && m.v > 0.1 ? m.paso : null
}
/** El mejor ardid u objeto para gastar en un momento del punto, o null si no compensa. */
export function mejorUso(p: Partida, yo: Lado, momentos: Uso['en'][], u: Unidad | null, n: Ajuste, azar: Azar): { x: Usable; sucesos: Suceso[]; v: number } | null {
  if (!n.ardides) return null
  const xs = usables(p, yo).filter((x) => momentos.includes(x.uso.en) && !x.uso.fijo && !vetoUso(p, x, x.uso.actor ? null : u) && !x.uso.haz?.some((h) => h.nota && x.uso.haz!.length === 1))
  if (!xs.length) return null
  const c = crearCampo(p, yo, { ...n, ruido: 0, casillas: Math.min(n.casillas, 24) }, azar), f = u && c.mias.find((q) => q.id === u.id), a = p.activa
  const plan = (d: Campo) => { const g = d.mias.find((q) => q.id === u!.id); return g && a ? (planear(d, g, Math.max(0, g.lpa - a.pa), a.hechas, a.movido, u!.orden, a.reaccion)[0]?.valor ?? 0) : 0 }
  let hoy: number | null = null, mejor: { x: Usable; sucesos: Suceso[]; v: number } | null = null
  for (const x of xs.sort(() => azar() - 0.5).slice(0, 5)) {
    const m = formas(c, x, u, null)[0]
    if (!m) continue
    const g = x.regla, xsu = usar(p, x, { u: m.q.actor ? unidad(p, m.q.actor) : u, contra: null, ...m.q }, azar).sucesos
    let v = m.v
    // Lo que cambia lo que puede hacer en esta activación se mide planeándola otra vez.
    if (u && f && x.uso.en === 'activacion' && (g.efecto || g.efectos || g.doble || g.rasgos || g.rebaja || g.mueve || g.mov || x.uso.haz?.some((h) => h.lpa && h.lpa > 0))) { hoy ??= plan(c); v = Math.max(v - 1.1, 0) * 0.4 + plan(crearCampo(imagina(p, usar(p, x, { u, contra: null, ...m.q }, media).sucesos), yo, c.n, () => 0.5)) - hoy - costeUso(p, x, u) * 0.95 }
    if (v > umbral(p, x, u) + (p.bandos[yo].pm <= 1 && costeUso(p, x, u) ? 0.5 : 0) && (!mejor || v > mejor.v)) mejor = { x, sucesos: xsu, v }
  }
  return mejor
}

/* ───────── en mitad de un ataque ───────── */
const conAsalto = (p: Partida, xs: Suceso[]) => imagina(p, xs)
/** Daño que se espera de lo que ya está tirado, a favor de quien ataca. */
function danoDisparo(p: Partida, a: AsaltoDisparo): number {
  const c = calcularDisparo(p, a)
  if (!c.obj) return 0
  if (a.defensa) return c.total
  if (!c.guardado) return c.ataques * Math.max(0, 7 - c.impactar) * (c.dano[0] + c.dano[1]) / 14 * (1 - 0.13 * (7 - c.od.salvacion) + 0.1 * c.reglas.penetracion) - (c.sinRepetir ? 0.8 : 0)
  const g = c.guardado.exitos, para = (c.nDef * Math.max(0, 7 - c.od.salvacion)) / 6 + (c.reserva?.guardados ?? 0)
  return Math.max(0, g.criticos * c.dano[1] + g.normales * c.dano[0] - para * c.dano[0]) + c.devasta - (c.repDef ? 0.6 : 0) - (c.repIguales ? 1 : 0)
}
/** Ventaja del atacante en un combate con los dados ya en la mesa. */
function notaLucha(p: Partida, a: AsaltoLucha): number {
  const v = ([0, 1] as const).map((i) => { const c = calcularLucha(p, a, i), g = a.lucha ? a.lucha.bandos[i].exitos : a.dados[i] ? guardarAtaque(a.dados[i]!, c.impactar, c.reglas, false, c.retoques).exitos : { criticos: c.ataques / 6, normales: (c.ataques * Math.max(0, 6 - c.impactar)) / 6 }; return g.criticos * c.dano[1] * 1.15 + g.normales * c.dano[0] + c.orden.length * 1.3 - c.podridos + (c.on.some((m) => m.efecto.anula || m.efecto.anulaMayor || m.efecto.mitad || m.efecto.aguante || m.efecto.resiste) ? 2 : 0) })
  return v[0] - v[1]
}
/** Lo mejor que puede gastar ahora mismo en el ataque en curso. */
export function usoEnAsalto(p: Partida, a: Asalto, yo: Lado, n: Ajuste, azar: Azar, soloDefensa = false): Suceso[] | null {
  const xs = usosAsalto(p, a, yo)
  if (!xs.length || (!n.ardides && !xs.some((q) => !costeUso(p, q.x, q.u)))) return null
  const nota = (q: Partida) => (!q.asalto ? 0 : q.asalto.tipo === 'disparo' ? danoDisparo(q, q.asalto) * (unidad(q, q.asalto.atacante).lado === yo ? 1 : -1) : notaLucha(q, q.asalto) * (unidad(q, q.asalto.atacante).lado === yo ? 1 : -1)), base = nota(p), mesa = notaMesa(p, yo)
  let mejor: { xs: Suceso[]; v: number } | null = null
  for (const { x, u, contra } of xs) {
    if (soloDefensa && u.id === a.atacante) continue
    const c = costeUso(p, x, u)
    if (c && !n.ardides) continue
    const quienes: (string | null)[] = x.uso.elige ? elegibles(p, x, u, contra).slice(0, 5) : [null], ops = opcionesDe(p, x)
    for (const e of quienes) for (const o of ops.length ? ops.map((k) => k.id) : [undefined]) {
      const q = imaginaUso(x, u, contra, e, o), ea = e ? p.unidades.find((k) => k.id === e) : null
      let v = nota(q) - base + (notaMesa(q, yo) - mesa) * 0.45
      // Que otro ocupe el sitio compensa si el que se salva vale bastante más.
      if (x.uso.haz?.some((h) => h.cubre) && ea) v = (valor(u) - valor(ea)) * 0.35 + (ea.heridas - u.heridas) * 0.12
      if (x.uso.haz?.some((h) => h.especial === 'anula-disparo')) v = 2.2
      if (x.uso.haz?.some((h) => h.acaba)) v = u.heridas < 5 && (a.tipo === 'lucha' && a.lucha ? a.lucha.bandos[a.atacante === u.id ? 1 : 0].exitos.criticos + a.lucha.bandos[a.atacante === u.id ? 1 : 0].exitos.normales : 0) ? 2.5 : -1
      // Salvar a alguien de caer vale mucho más que el daño que se ahorra.
      if (a.tipo === 'disparo' && q.asalto?.tipo === 'disparo' && a.blanco && a.defensa) { const h = unidad(p, a.blanco).heridas, antes = danoDisparo(p, a) >= h, luego = danoDisparo(q, q.asalto) >= h; if (antes !== luego) v += 4 }
      if (v > (c ? 1.4 + (p.bandos[yo].pm <= 1 && p.punto < 4 ? 0.6 : 0) : 0.3) && (!mejor || v > mejor.v)) mejor = { xs: usar(p, x, { u, contra, elegido: e, opcion: o }, azar).sucesos, v }
    }
  }
  return mejor?.xs ?? null
  function imaginaUso(x: Usable, u: Unidad, contra: Unidad | null, e: string | null, o?: string) { return conAsalto(p, usar(p, x, { u, contra, elegido: e, opcion: o }, () => 0.99).sucesos) }
  function valor(u: Unidad) { const g = agenteDe(p, u); return 5 + g.heridas * 0.45 + g.lpa * 1.2 + (g.lider ? 4 : 0) }
}
