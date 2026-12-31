/**
 * Física de la bandeja de dados. Solo es puesta en escena: el valor de cada dado ya lo ha decidido el motor
 * antes de lanzar. Aquí se simula una caída real, se mira qué cara queda arriba y se pinta en ella ese valor.
 * Así la tirada es creíble, nunca se corrige a la vista y no puede alterar el resultado.
 */
export type V3 = [number, number, number]
export type Giro = [number, number, number, number]
/** Normales locales de las seis caras, en el orden de los materiales de una caja */
export const CARAS: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
/** Valor impreso en cada cara: las opuestas suman 7 */
export const VALOR_CARA = [2, 5, 1, 6, 3, 4]
export interface Caida { n: number; cuadros: number; /** Segundos entre cuadros */ paso: number; /** 7 números por dado y cuadro: posición y giro */ datos: Float32Array; golpes: { t: number; fuerza: number }[]; /** Cara que queda arriba en cada dado */ arriba: number[] }

const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const punto = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const girar = (q: Giro, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = cruz(u, v).map((x) => x * 2) as V3, c = cruz(u, t); return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]] }
export const componer = (a: Giro, b: Giro): Giro => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const normal = (q: Giro): Giro => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
/** Giro más corto que lleva una dirección a otra */
export function deA(a: V3, b: V3): Giro {
  const d = punto(a, b)
  if (d < -0.99999) { const e: V3 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], c = cruz(a, e), l = Math.hypot(...c); return [c[0] / l, c[1] / l, c[2] / l, 0] }
  const c = cruz(a, b)
  return normal([c[0], c[1], c[2], 1 + d])
}
export const caraArriba = (q: Giro) => { let k = 0, m = -2; CARAS.forEach((c, i) => { const y = girar(q, c)[1]; if (y > m) { m = y; k = i } }); return k }
/** Giro previo del dibujo para que `valor` quede en la cara que la física dejará arriba. */
export const vestirCara = (valor: number, arriba: number): Giro => deA(CARAS[VALOR_CARA.indexOf(valor)], CARAS[arriba])

const ESQ: V3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 0.5, y * 0.5, z * 0.5] as V3)))
const G = 44, H = 1 / 180, INERCIA = 6 // 1/I de un cubo de masa y lado 1
/**
 * Lanza `n` dados de lado 1 en una bandeja centrada en el origen. El suelo es y = 0.
 * `desde` es el lado por el que entran: -1 izquierda, 1 derecha.
 */
export function lanzar(n: number, ancho: number, fondo: number, azar: () => number, desde: -1 | 1 = -1): Caida {
  const X = Math.max(0.8, ancho / 2 - 0.06), Z = Math.max(0.8, fondo / 2 - 0.06), al = (a: number, b: number) => a + azar() * (b - a)
  const ds = Array.from({ length: n }, (_, i) => ({ p: [desde * (X - 0.7) - desde * (i % 2) * 1.15, 1.5 + Math.floor(i / 2) * 1.2, al(-1, 1) * Math.max(0, Z - 0.8)] as V3, v: [-desde * al(0.75, 1.15) * Math.min(17, 5 + ancho * 1.25), al(-5, 1), al(-4, 4)] as V3, w: [al(-14, 14), al(-9, 9), -(-desde) * al(8, 19)] as V3, q: normal([al(-1, 1), al(-1, 1), al(-1, 1), al(-1, 1)]), quieto: 0 }))
  const hist: number[] = [], golpes: Caida['golpes'] = []
  const choque = (d: (typeof ds)[number], r: V3, nor: V3, e0: number, roce: number) => {
    const w = cruz(d.w, r), v: V3 = [d.v[0] + w[0], d.v[1] + w[1], d.v[2] + w[2]], vn = punto(v, nor)
    if (vn >= 0) return 0
    const rn = cruz(r, nor), kn = 1 + INERCIA * punto(rn, rn), e = vn < -2.2 ? e0 : 0, j = (-(1 + e) * vn) / kn
    const aplica = (i: V3) => { const t = cruz(r, i); for (let k = 0; k < 3; k++) { d.v[k] += i[k]; d.w[k] += t[k] * INERCIA } }
    aplica([nor[0] * j, nor[1] * j, nor[2] * j])
    const w2 = cruz(d.w, r), u: V3 = [d.v[0] + w2[0], d.v[1] + w2[1], d.v[2] + w2[2]], un = punto(u, nor), t: V3 = [u[0] - nor[0] * un, u[1] - nor[1] * un, u[2] - nor[2] * un], l = Math.hypot(...t)
    if (l > 1e-4) { const tn: V3 = [t[0] / l, t[1] / l, t[2] / l], rt = cruz(r, tn), jt = Math.min(roce * j, l / (1 + INERCIA * punto(rt, rt))); aplica([-tn[0] * jt, -tn[1] * jt, -tn[2] * jt]) }
    return -vn
  }
  let s = 0
  const MAX = Math.round(2.3 / H)
  for (; s < MAX; s++) {
    if (s % 3 === 0) for (const d of ds) hist.push(...d.p, ...d.q)
    let vivos = 0
    for (const d of ds) {
      if (d.quieto > 14) continue
      vivos++
      d.v[1] -= G * H
      for (let k = 0; k < 3; k++) { d.p[k] += d.v[k] * H; d.w[k] *= 1 - 0.55 * H }
      d.q = normal(((q, w): Giro => { const g = componer([w[0], w[1], w[2], 0], q); return [q[0] + g[0] * H * 0.5, q[1] + g[1] * H * 0.5, q[2] + g[2] * H * 0.5, q[3] + g[3] * H * 0.5] })(d.q, d.w))
      const rs = ESQ.map((c) => girar(d.q, c))
      let fuerza = 0, hunde = 0
      for (let it = 0; it < 3; it++) for (const r of rs) {
        if (d.p[1] + r[1] < 0) { fuerza = Math.max(fuerza, choque(d, r, [0, 1, 0], 0.46, 0.3)); if (!it) hunde = Math.max(hunde, -(d.p[1] + r[1])) }
        for (const [k, L] of [[0, X], [2, Z]] as const) { const x = d.p[k] + r[k]; if (Math.abs(x) > L) { const m: V3 = [0, 0, 0]; m[k] = -Math.sign(x); fuerza = Math.max(fuerza, choque(d, r, m, 0.45, 0.2)); if (!it) d.p[k] -= (x - Math.sign(x) * L) * 0.8 } }
      }
      d.p[1] += hunde * 0.7
      if (fuerza > 3) golpes.push({ t: s * H, fuerza: Math.min(1, fuerza / 20) })
      // Casi plano y casi parado: se deja caer del todo sobre su cara y descansa.
      const c = caraArriba(d.q), ar = girar(d.q, CARAS[c]), lento = Math.hypot(...d.v) + Math.hypot(...d.w) * 0.5
      if (lento < 2.6 && ar[1] > 0.94 && d.p[1] < 0.62) { const g = deA(ar, [0, 1, 0]); d.q = normal(componer([g[0] * 0.3, g[1] * 0.3, g[2] * 0.3, 1 - 0.3 + g[3] * 0.3], d.q)); d.w = d.w.map((x) => x * 0.72) as V3; d.v = d.v.map((x, k) => (k === 1 ? x : x * 0.8)) as V3; d.quieto++ } else d.quieto = 0
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = ds[i], b = ds[j], r: V3 = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l = Math.hypot(...r) || 0.01
      if (l >= 1.16) continue
      const m: V3 = [r[0] / l, r[1] / l * 0.35, r[2] / l], q = Math.hypot(...m) || 1; for (let k = 0; k < 3; k++) m[k] /= q
      const vr = (b.v[0] - a.v[0]) * m[0] + (b.v[1] - a.v[1]) * m[1] + (b.v[2] - a.v[2]) * m[2], sep = (1.16 - l) * 0.24
      for (let k = 0; k < 3; k++) { a.p[k] -= m[k] * sep; b.p[k] += m[k] * sep }
      if (vr < 0) { const jv = -vr * 0.68; for (let k = 0; k < 3; k++) { a.v[k] -= m[k] * jv; b.v[k] += m[k] * jv } if (vr < -4) { golpes.push({ t: s * H, fuerza: Math.min(1, -vr / 24) }); a.w[2] += al(-4, 4); b.w[0] += al(-4, 4) } }
      if (sep > 0.004) { a.quieto = Math.min(a.quieto, 8); b.quieto = Math.min(b.quieto, 8) }
    }
    if (!vivos) break
  }
  // Último cuadro, exactamente apoyado sobre la cara que ha salido.
  const arriba = ds.map((d) => caraArriba(d.q))
  for (const [i, d] of ds.entries()) { d.q = normal(componer(deA(girar(d.q, CARAS[arriba[i]]), [0, 1, 0]), d.q)); d.p[1] = 0.5; hist.push(...d.p, ...d.q) }
  return { n, cuadros: hist.length / 7 / Math.max(1, n), paso: H * 3, datos: Float32Array.from(hist), golpes, arriba }
}
