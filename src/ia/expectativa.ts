import { guardarAtaque, repartirDefensa, type Dado, type Exitos } from '../motor/dados'
import { jugadasPosibles, resolverJugada, type Jugada, type Lucha } from '../motor/combate'
import type { Reglas } from '../motor/reglasArma'

/** Reparto de probabilidad del daño de un ataque, calculado de forma exacta y guardado en memoria. */
export interface Golpe { medio: number; dist: number[] }
export interface PerfilAtaque { n: number; imp: number; reglas: Reglas; dano: [number, number] }
export interface PerfilDefensa { salv: number; crit: number; cubierto: boolean; ofuscado: boolean; resiste: boolean }

const memoria = new Map<string, Golpe>()
const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880]
const multi = (n: number, a: number, b: number) => factorial[n] / (factorial[a] * factorial[b] * factorial[n - a - b])
const caras = (imp: number, crit: number) => { let c = 0, k = 0; for (let v = 2; v <= 6; v++) { if (v !== 6 && v < imp) continue; if (v === 6 || v >= crit) c++; else k++ } return [c / 6, k / 6, 1 - (c + k) / 6] as const }

/** Probabilidad de cada pareja críticos/normales tras repeticiones razonables. */
function exitos(a: PerfilAtaque): Map<number, number> {
  const r = a.reglas, seguros = Math.min(r.certera, a.n), m = a.n - seguros
  let [c, k, f] = caras(a.imp, r.letal ?? 6)
  if (r.implacable) { const g = f; c += g * c; k += g * k; f = 1 - c - k }
  else if (r.incesante) { const g = Math.min(f, 0.24); c += g * c; k += g * k; f = 1 - c - k }
  const out = new Map<number, number>(), mete = (x: number, y: number, p: number) => out.set(x * 16 + y, (out.get(x * 16 + y) ?? 0) + p)
  for (let x = 0; x <= m; x++) for (let y = 0; x + y <= m; y++) {
    const z = m - x - y, p = multi(m, x, y) * c ** x * k ** y * f ** z
    if (!p) continue
    if (r.equilibrada && !r.implacable && !r.incesante && z) { const [c1, k1, f1] = caras(a.imp, r.letal ?? 6); mete(x + 1, y + seguros, p * c1); mete(x, y + 1 + seguros, p * k1); mete(x, y + seguros, p * f1) } else mete(x, y + seguros, p)
  }
  return out
}
/** Las mismas funciones del motor aplican Severa, Castigadora, ofuscación y el resto. */
const comoDados = (x: number, y: number, n: number): Dado[] => Array.from({ length: n }, (_, i) => ({ valor: i < x ? 6 : i < x + y ? null : 1, repetido: false }))

export function esperar(a: PerfilAtaque, d: PerfilDefensa): Golpe {
  const r = a.reglas, id = [a.n, a.imp, a.dano, r.letal, r.certera, r.penetracion, r.criticosPenetracion, r.devastadora, +r.severa, +r.castigadora, +r.desgarradora, +r.implacable, +r.incesante, +r.equilibrada, +r.saturacion, d.salv, d.crit, +d.cubierto, +d.ofuscado, +d.resiste].join()
  const ya = memoria.get(id)
  if (ya) return ya
  const dist: number[] = [], suma = (n: number, p: number) => { dist[n] = (dist[n] ?? 0) + p }, [dc, dk] = caras(d.salv, d.crit)
  for (const [clave, p] of exitos(a)) {
    const x = clave >> 4, y = clave & 15, g = guardarAtaque(comoDados(x, y, a.n), 2, r, d.ofuscado).exitos, total = Math.max(0, 3 - Math.max(r.penetracion, g.criticos ? r.criticosPenetracion : 0)), fijos = Math.min(total, d.cubierto && !r.saturacion ? 1 : 0), m = total - fijos, dev = r.devastadora * g.criticos
    for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) {
      const q = p * multi(m, i, j) * dc ** i * dk ** j * (1 - dc - dk) ** (m - i - j)
      if (q < 1e-9) continue
      const e: Exitos = { criticos: i, normales: j + fijos }, b = repartirDefensa(g, e, a.dano), grandes = d.resiste ? (a.dano[1] >= 3 ? b.criticos : 0) + (a.dano[0] >= 3 ? b.normales : 0) : 0
      for (let s = 0; s <= grandes; s++) suma(b.dano + dev - s, q * (grandes ? multi(grandes, s, 0) * 0.5 ** grandes : 1))
    }
  }
  const limpio = Array.from(dist, (v) => v ?? 0), res = { dist: limpio, medio: limpio.reduce((s, v, n) => s + v * n, 0) }
  if (memoria.size > 6000) memoria.clear()
  memoria.set(id, res)
  return res
}
/** Probabilidad de hacer al menos `h` de daño. */
export const alMenos = (g: Golpe, h: number) => { let s = 0; for (let n = Math.max(0, h); n < g.dist.length; n++) s += g.dist[n]; return s }
/** Daño medio sin contar el que sobra al incapacitar. */
export const util = (g: Golpe, h: number) => g.dist.reduce((s, v, n) => s + v * Math.min(n, h), 0)

/* ───────── cuerpo a cuerpo ───────── */
export interface Pesos { mio: number; suyo: number }
/** Mejor forma de resolver una lucha para quien tiene el turno, mirando hasta el final. */
export function mejorJugada(l: Lucha, yo: 0 | 1, w: Pesos): { jugada: Jugada | null; valor: number } {
  const memo = new Map<string, number>(), clave = (x: Lucha) => [x.turno, +x.acabada, ...x.bandos.flatMap((b) => [b.exitos.criticos, b.exitos.normales, b.heridas, +!!b.haGolpeado, +!!b.haChocado, b.aguante ?? 0, +!!b.mitad, b.anula ?? 0, b.anulaMayor ?? 0, b.rebaja ?? 0, b.doblete ?? ''])].join()
  const nota = (x: Lucha) => { const a = x.bandos[yo], b = x.bandos[1 - yo], a0 = l.bandos[yo].heridas, b0 = l.bandos[1 - yo].heridas; return w.suyo * ((b0 - b.heridas) / b0) * 0.7 + (b.heridas <= 0 ? w.suyo * 0.6 : 0) - w.mio * ((a0 - a.heridas) / a0) * 0.7 - (a.heridas <= 0 ? w.mio * 0.6 : 0) }
  const valor = (x: Lucha): number => {
    if (x.acabada) return nota(x)
    const k = clave(x), ya = memo.get(k)
    if (ya !== undefined) return ya
    const js = jugadasPosibles(x), v = js.length ? js.map((j) => valor(resolverJugada(x, j).lucha)) : [nota(x)], r = x.turno === yo ? Math.max(...v) : Math.min(...v)
    memo.set(k, r)
    return r
  }
  let jugada: Jugada | null = null, mejor = -Infinity
  for (const j of jugadasPosibles(l)) { const v = valor(resolverJugada(l, j).lucha) * (l.turno === yo ? 1 : -1); if (v > mejor) { mejor = v; jugada = j } }
  return { jugada, valor: mejor }
}
const memoLucha = new Map<string, { hago: number; mato: number; recibo: number; caigo: number }>()
/** Resultado medio de un combate si ambos juegan bien. Se calcula con los repartos más probables de éxitos. */
export function esperarLucha(a: PerfilAtaque, b: PerfilAtaque, ha: number, hb: number, ra: boolean, rb: boolean) {
  const f = (x: PerfilAtaque) => [x.n, x.imp, x.dano, x.reglas.letal, x.reglas.certera, +x.reglas.severa, +x.reglas.brutal, +x.reglas.choque, +x.reglas.incesante, +x.reglas.implacable, +x.reglas.equilibrada].join(), id = `${f(a)}|${f(b)}|${ha}|${hb}|${+ra}${+rb}`
  const ya = memoLucha.get(id)
  if (ya) return ya
  const top = (x: PerfilAtaque) => { const m = new Map<number, number>(); for (const [k, p] of exitos(x)) { const g = guardarAtaque(comoDados(k >> 4, k & 15, x.n), 2, x.reglas).exitos, c = g.criticos * 16 + g.normales; m.set(c, (m.get(c) ?? 0) + p) } const xs = [...m].sort((p, q) => q[1] - p[1]).slice(0, 7), t = xs.reduce((s, y) => s + y[1], 0); return xs.map(([k, p]) => [k >> 4, k & 15, p / t] as const) }
  // Resistencia: de media quita medio punto a los golpes de 3 o más.
  const baja = (d: [number, number], r: boolean): [number, number] => (r ? [d[0] - (d[0] >= 3 ? 0.5 : 0), d[1] - (d[1] >= 3 ? 0.5 : 0)] : d)
  const o = { hago: 0, mato: 0, recibo: 0, caigo: 0 }
  for (const [c1, n1, p1] of top(a)) for (const [c2, n2, p2] of top(b)) {
    let l: Lucha = { turno: c1 + n1 ? 0 : 1, acabada: c1 + n1 + c2 + n2 === 0, bandos: [{ exitos: { criticos: c1, normales: n1 }, dano: baja(a.dano, rb), reglas: a.reglas, heridas: ha }, { exitos: { criticos: c2, normales: n2 }, dano: baja(b.dano, ra), reglas: b.reglas, heridas: hb }] }
    for (let i = 0; i < 16 && !l.acabada; i++) { const j = mejorJugada(l, l.turno, { mio: 1, suyo: 1 }).jugada; if (!j) break; l = resolverJugada(l, j).lucha }
    const p = p1 * p2
    o.hago += p * (hb - l.bandos[1].heridas); o.recibo += p * (ha - l.bandos[0].heridas); o.mato += p * +(l.bandos[1].heridas <= 0); o.caigo += p * +(l.bandos[0].heridas <= 0)
  }
  if (memoLucha.size > 3000) memoLucha.clear()
  memoLucha.set(id, o)
  return o
}
