/** Cómo decide la IA sobre ardides y objetos: imagina la mesa con y sin ellos y se queda con lo que más gana. */
import type { Lado, Uso } from '../tipos'
import { calcularDisparo, calcularLucha, type Asalto, type AsaltoDisparo, type AsaltoLucha } from '../motor/asalto'
import { guardarAtaque, type Azar } from '../motor/dados'
import { agenteDe, aplicar, lpaDe, otro, rechazo, unidad, vivas, type Partida, type Suceso, type Unidad } from '../motor/partida'
import { costeUso, elegibles, opcionesDe, resolverOferta, tandables, usable, usableDe, usables, usar, usosAsalto, vetoUso, type Usable } from '../motor/usos'
import { crearCampo, type Campo } from './campo'
import { formas, mejorLibre } from './acciones'
import { planearBase, posicion, type PasoPlan } from './planes'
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
/* ───────── cuándo lo usa ───────── */
const umbral = (c: Campo, x: Usable, u: Unidad | null) => (costeUso(c.p, x, u) ? c.w.umbralPM + costeUso(c.p, x, u) * c.w.pm : 0.05)
/** Lo que está pendiente de su decisión. */
export function decidirOferta(p: Partida, yo: Lado, n: Ajuste, azar: Azar): Suceso[] {
  const o = p.ofertas![0], x = usableDe(p, o), u = o.unidad ? unidad(p, o.unidad) : null, contra = o.contra ? unidad(p, o.contra) : null
  if (!x || vetoUso(p, x, null, contra)) return resolverOferta(p, false, {}, azar)
  if (x.uso.fijo && x.uso.elige?.que !== 'sitio' && !opcionesDe(p, x).length) { const e = x.uso.elige ? elegibles(p, x, u, contra).sort((a, b) => (p.unidades.find((k) => k.id === a)?.heridas ?? 0) - (p.unidades.find((k) => k.id === b)?.heridas ?? 0))[0] : null; return resolverOferta(p, !x.uso.elige || !!e, { elegido: e }, azar) }
  // Al novato se le pasan muchas de las ocasiones que le dan sus reglas.
  if (n.usa < 1 && azar() > n.usa) return resolverOferta(p, false, {}, azar)
  const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), m = formas(c, x, u, contra)[0], va = !!m && m.v > umbral(c, x, u)
  return resolverOferta(p, va, va ? { elegido: m.elegido, opcion: m.opcion, sitio: m.sitio, actor: m.actor } : {}, azar)
}
/** En una tanda, mueve a quien más gana y termina cuando ya nadie mejora. */
export function decidirTanda(p: Partida, yo: Lado, n: Ajuste, azar: Azar): Suceso[] {
  const t = p.tanda!, x = usable(p, t.lado, t.id, t.k)!, us = tandables(p, t), l = x.uso.tanda!.libre
  if (l.acciones.includes('orden')) {
    const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), m = us.map((u) => { const f = c.mias.find((q) => q.id === u.id), v = f ? posicion(c, f, f.x, f.y, u.orden === 'ocultar' ? 'trabar' : 'ocultar').valor - posicion(c, f, f.x, f.y, u.orden).valor : 0; return { u, v } }).sort((a, b) => b.v - a.v)[0]
    return m && m.v > 0.4 ? [{ t: 'orden', unidad: m.u.id, orden: m.u.orden === 'ocultar' ? 'trabar' : 'ocultar' }, { t: 'tanda', tanda: { ...t, quedan: t.quedan - 1, hechos: [...t.hechos, m.u.id] } }] : [{ t: 'finTanda' }]
  }
  const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), m = us.map((u) => ({ u, v: mejorLibre(c, u, l)?.v ?? 0 })).sort((a, b) => b.v - a.v)[0]
  return m && m.v > 0.4 ? [{ t: 'libre', unidad: m.u.id, libre: l, nombre: x.nombre }] : [{ t: 'finTanda' }]
}
/** Qué hace con la acción gratis que tiene entre manos. */
export function pasoLibre(p: Partida, yo: Lado, n: Ajuste, azar: Azar): PasoPlan | null {
  const l = p.activa!.libre!, u = unidad(p, p.activa!.unidad), m = mejorLibre(crearCampo(p, yo, { ...n, ruido: 0 }, azar), u, l)
  return m && m.v > 0.1 ? m.paso : null
}
/** El mejor ardid u objeto para gastar en un momento del punto, o null si no compensa. */
export function mejorUso(p: Partida, yo: Lado, momentos: Uso['en'][], u: Unidad | null, n: Ajuste, azar: Azar): { x: Usable; sucesos: Suceso[]; v: number } | null {
  if (n.usa < 1 && azar() > n.usa) return null
  const xs = usables(p, yo).filter((x) => momentos.includes(x.uso.en) && !x.uso.fijo && !vetoUso(p, x, x.uso.actor ? null : u) && !x.uso.haz?.some((h) => h.nota && x.uso.haz!.length === 1) && (!u || !x.agente || x.agente === u.agente))
  if (!xs.length) return null
  const c = crearCampo(p, yo, { ...n, ruido: 0, casillas: Math.min(n.casillas, 24) }, azar), f = u && c.mias.find((q) => q.id === u.id), a = p.activa
  const plan = (d: Campo) => { const g = d.mias.find((q) => q.id === u!.id); return g && a ? (planearBase(d, g, Math.max(0, g.lpa - a.pa), a.hechas, a.movido, u!.orden, a.reaccion)[0]?.valor ?? 0) : 0 }
  let hoy: number | null = null, mejor: { x: Usable; sucesos: Suceso[]; v: number } | null = null
  for (const x of xs.sort(() => azar() - 0.5).slice(0, n.casillas < 20 ? 4 : 9)) {
    const m = formas(c, x, u, null)[0]
    if (!m) continue
    const g = x.regla, q = { elegido: m.elegido, opcion: m.opcion, sitio: m.sitio }, quien = m.actor ? unidad(p, m.actor) : u
    if (x.agente && !quien) continue
    const xsu = usar(p, x, { u: quien, contra: null, ...q }, azar).sucesos
    let v = m.v - costeUso(p, x, u) * c.w.pm
    // Lo que cambia lo que puede hacer en esta activación se mide planeándola otra vez.
    if (u && f && x.uso.en === 'activacion' && (g.efecto || g.efectos || g.doble || g.rasgos || g.rebaja || g.mueve || g.mov || x.uso.haz?.some((h) => h.lpa && h.lpa > 0))) { hoy ??= plan(c); v = Math.max(v - 1.1, 0) * 0.4 + plan(crearCampo(imagina(p, usar(p, x, { u, contra: null, ...q }, media).sucesos), yo, c.n, () => 0.5)) - hoy - (x.uso.cuesta?.n ?? 0) * c.w.punto * 0.7 - costeUso(p, x, u) * c.w.pm }
    if (v > (costeUso(p, x, u) ? c.w.umbralPM : 0.05) + (p.bandos[yo].pm <= 1 && costeUso(p, x, u) ? 0.5 : 0) && (!mejor || v > mejor.v)) mejor = { x, sucesos: xsu, v }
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
  if (!xs.length || (n.usa < 1 && azar() > n.usa)) return null
  const nota = (q: Partida) => (!q.asalto ? 0 : q.asalto.tipo === 'disparo' ? danoDisparo(q, q.asalto) * (unidad(q, q.asalto.atacante).lado === yo ? 1 : -1) : notaLucha(q, q.asalto) * (unidad(q, q.asalto.atacante).lado === yo ? 1 : -1)), base = nota(p), mesa = notaMesa(p, yo)
  let mejor: { xs: Suceso[]; v: number } | null = null
  for (const { x, u, contra } of xs) {
    if (soloDefensa && u.id === a.atacante) continue
    const c = costeUso(p, x, u)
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
      v -= (x.uso.cuesta?.n ?? 0) * 0.45
      if (v > (c ? 1.4 + (p.bandos[yo].pm <= 1 && p.punto < 4 ? 0.6 : 0) : 0.3) && (!mejor || v > mejor.v)) mejor = { xs: usar(p, x, { u, contra, elegido: e, opcion: o }, azar).sucesos, v }
    }
  }
  return mejor?.xs ?? null
  function imaginaUso(x: Usable, u: Unidad, contra: Unidad | null, e: string | null, o?: string) { return conAsalto(p, usar(p, x, { u, contra, elegido: e, opcion: o }, () => 0.99).sucesos) }
  function valor(u: Unidad) { const g = agenteDe(p, u); return 5 + g.heridas * 0.45 + g.lpa * 1.2 + (g.lider ? 4 : 0) }
}
