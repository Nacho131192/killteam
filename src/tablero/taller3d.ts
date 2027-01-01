import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Materiales } from './materiales3d'

/**
 * Taller de geometría. Cada pieza se monta con muchas partes y al final se funden en una malla por
 * material: así una escena con miles de caras se dibuja en unas decenas de llamadas.
 */
type Clave = keyof Materiales
const E = new T.Euler(), Q = new T.Quaternion(), UNO = new T.Vector3(1, 1, 1)
export const en = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, k: number | T.Vector3 = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), typeof k === 'number' ? UNO.clone().multiplyScalar(k) : k)

/** UV en pulgadas y atributos de envejecido. Sin medidas de cara, la parte no tiene canto que gastar. */
export function preparar(g: T.BufferGeometry, oc = 1): T.BufferGeometry {
  const k = g.index ? g.toNonIndexed() : g
  if (k !== g) g.dispose()
  const p = k.attributes.position, n = k.attributes.normal, N = p.count, uv = new Float32Array(N * 2), cara = new Float32Array(N * 4), ao = new Float32Array(N).fill(oc)
  // La proyección se decide por triángulo: por vértice, las curvas se rasgarían.
  for (let i = 0; i < N; i += 3) {
    const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2))
    for (let j = i; j < i + 3; j++) { uv[j * 2] = ax > ay && ax > az ? p.getZ(j) : p.getX(j); uv[j * 2 + 1] = ay > ax && ay > az ? p.getZ(j) : p.getY(j); cara[j * 4 + 2] = cara[j * 4 + 3] = 99 }
  }
  k.setAttribute('uv', new T.BufferAttribute(uv, 2))
  if (!k.attributes.aCara) k.setAttribute('aCara', new T.BufferAttribute(cara, 4))
  if (!k.attributes.aOc) k.setAttribute('aOc', new T.BufferAttribute(ao, 1))
  for (const a of Object.keys(k.attributes)) if (!['position', 'normal', 'uv', 'aCara', 'aOc'].includes(a)) k.deleteAttribute(a)
  k.morphAttributes = {}
  k.clearGroups()
  return k
}
/** Caja con los doce cantos achaflanados. Guarda en cada cara la distancia al borde para gastarla ahí. */
export function caja(x: number, y: number, z: number, b = 0.03, oc = 1): T.BufferGeometry {
  const h = [x / 2, y / 2, z / 2], q = Math.min(b, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45), pos: number[] = [], nor: number[] = [], car: number[] = []
  const tri = (a: number[], c: number[], d: number[], n: number[], fa: number[], fc: number[], fd: number[]) => {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], s = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]
    for (const [p, f] of s > 0 ? [[a, fa], [c, fc], [d, fd]] : [[a, fa], [d, fd], [c, fc]]) { pos.push(...p); nor.push(...n); car.push(...f) }
  }
  for (let e = 0; e < 3; e++) {
    const u = (e + 1) % 3, v = (e + 2) % 3
    for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[e] = s
      const pt = (a: number, c: number) => { const p = [0, 0, 0]; p[e] = s * h[e]; p[u] = a * (h[u] - q); p[v] = c * (h[v] - q); return p }, ca = (a: number, c: number) => [a * (h[u] - q), c * (h[v] - q), h[u] < 0.06 ? 99 : h[u] - q, h[v] < 0.06 ? 99 : h[v] - q]
      tri(pt(-1, -1), pt(1, -1), pt(1, 1), n, ca(-1, -1), ca(1, -1), ca(1, 1)); tri(pt(-1, -1), pt(1, 1), pt(-1, 1), n, ca(-1, -1), ca(1, 1), ca(-1, 1))
    }
    // Chaflanes paralelos al eje e: canto siempre gastado (distancia 0).
    const F = [0, 0, 0, 0]
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const n = [0, 0, 0]; n[u] = s * Math.SQRT1_2; n[v] = t * Math.SQRT1_2
      const pt = (a: number, k: number) => { const p = [0, 0, 0]; p[e] = a * (h[e] - q); p[u] = s * (h[u] - (k ? q : 0)); p[v] = t * (h[v] - (k ? 0 : q)); return p }
      tri(pt(-1, 0), pt(1, 0), pt(1, 1), n, F, F, F); tri(pt(-1, 0), pt(1, 1), pt(-1, 1), n, F, F, F)
    }
  }
  const F = [0, 0, 0, 0], c3 = 1 / Math.sqrt(3)
  for (const a of [-1, 1]) for (const c of [-1, 1]) for (const d of [-1, 1]) tri([a * h[0], c * (h[1] - q), d * (h[2] - q)], [a * (h[0] - q), c * h[1], d * (h[2] - q)], [a * (h[0] - q), c * (h[1] - q), d * h[2]], [a * c3, c * c3, d * c3], F, F, F)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aCara', new T.Float32BufferAttribute(car, 4)); g.setAttribute('aOc', new T.BufferAttribute(new Float32Array(pos.length / 3).fill(oc), 1))
  return g
}
export class Taller {
  private partes = new Map<Clave, T.BufferGeometry[]>()
  /** Transformación que se aplica a lo que se añada a continuación */
  base = new T.Matrix4()
  mas(mat: Clave, g: T.BufferGeometry, m?: T.Matrix4, oc = 1) {
    const k = preparar(g, oc), t = m ? this.base.clone().multiply(m) : this.base
    k.applyMatrix4(t)
    if (t.determinant() < 0) for (const n of ['position', 'normal', 'uv', 'aCara']) { const a = k.attributes[n] as T.BufferAttribute, s = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const v = a.array[(i + 1) * s + c]; a.array[(i + 1) * s + c] = a.array[(i + 2) * s + c]; a.array[(i + 2) * s + c] = v } }
    const xs = this.partes.get(mat)
    if (xs) xs.push(k); else this.partes.set(mat, [k])
    return this
  }
  caja(mat: Clave, x: number, y: number, z: number, m?: T.Matrix4, b = 0.03, oc = 1) { return this.mas(mat, caja(x, y, z, b, oc), m, oc) }
  /** Fila de remaches o pernos entre dos puntos */
  pernos(mat: Clave, a: [number, number, number], b: [number, number, number], n: number, r = 0.035, giro: [number, number, number] = [0, 0, 0]) {
    for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; this.mas(mat, new T.SphereGeometry(r, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), en(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, ...giro)) }
    return this
  }
  /** Tubo por una serie de puntos, con codos suaves */
  tubo(mat: Clave, pts: number[][], r: number, lados = 8, tramos?: number, tenso = 0.12) { return this.mas(mat, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2])), false, 'catmullrom', tenso), tramos ?? pts.length * 5, r, lados, false)) }
  terminar(mats: Materiales, destino = new T.Group()): T.Group {
    for (const [k, gs] of this.partes) {
      const g = mergeGeometries(gs, false)
      gs.forEach((x) => x.dispose())
      if (!g) continue
      const m = new T.Mesh(g, mats[k]), luz = ['brasa', 'lumen', 'frio', 'sombra'].includes(k)
      m.castShadow = !luz && k !== 'cristal' && k !== 'charco'; m.receiveShadow = !luz
      destino.add(m)
    }
    this.partes.clear()
    return destino
  }
}
/** Azar repetible, para que una pieza no cambie de forma al redibujarla. */
export const azarDe = (s: string) => { let h = 7; for (const c of s) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; return () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296) }
/** Cascote: un poliedro con los vértices movidos. */
export function cascote(r: () => number, t: number): T.BufferGeometry {
  const g = new T.IcosahedronGeometry(t, 0), p = g.attributes.position, v = new Map<string, number>()
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let s = v.get(k); if (s === undefined) v.set(k, (s = 0.65 + r() * 0.6)); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.75, p.getZ(i) * s) }
  g.computeVertexNormals()
  return g
}
