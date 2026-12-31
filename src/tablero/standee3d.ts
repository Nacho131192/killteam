import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ojiva } from './terreno3d'
import { caja, cascote, azarDe, en, preparar } from './taller3d'

/** Proporción del recorte: 480 × 704 puntos, alto 1 y pies en el origen. */
const W = 480, H = 704, PROP = W / H
/** Rejilla con la que se calcula el contorno troquelado */
const M = 90, N = 132
export interface Recorte { mapa: T.CanvasTexture; relieve: T.CanvasTexture | null; placa: T.BufferGeometry }

const lienzo = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const }

/** Quita el fondo de una foto si es liso: inunda desde los bordes lo que se parece a su color. */
function quitarFondo(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement | null {
  const [c, x] = lienzo(w, h)
  x.drawImage(img, 0, 0, w, h)
  const d = x.getImageData(0, 0, w, h), p = d.data, borde: number[] = []
  let hueco = 0
  for (let i = 3; i < p.length; i += 4) if (p[i] < 24) hueco++
  // La imagen ya venía recortada.
  if (hueco > w * h * 0.06) return hueco < w * h * 0.93 ? c : null
  for (let i = 0; i < w; i++) borde.push(i, Math.floor(h * 0.04) * w + i)
  for (let j = 0; j < h * 0.7; j++) borde.push(j * w, j * w + w - 1)
  const med = [0, 0, 0]
  for (const i of borde) for (let k = 0; k < 3; k++) med[k] += p[i * 4 + k] / borde.length
  const lejos = (i: number) => Math.hypot(p[i * 4] - med[0], p[i * 4 + 1] - med[1], p[i * 4 + 2] - med[2])
  if (borde.filter((i) => lejos(i) > 46).length > borde.length * 0.12) return null
  const visto = new Uint8Array(w * h), cola = borde.filter((i) => lejos(i) < 52)
  cola.forEach((i) => { visto[i] = 1 })
  while (cola.length) { const i = cola.pop()!, a = i % w; for (const j of [a ? i - 1 : -1, a < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !visto[j] && lejos(j) < 52) { visto[j] = 1; cola.push(j) } }
  const quitado = visto.reduce((s, v) => s + v, 0) / (w * h)
  if (quitado < 0.14 || quitado > 0.86) return null
  for (let i = 0; i < w * h; i++) if (visto[i]) p[i * 4 + 3] = 0; else { const a = i % w; if ((a && visto[i - 1]) || (a < w - 1 && visto[i + 1]) || visto[i - w] || visto[i + w]) p[i * 4 + 3] = 120 }
  x.putImageData(d, 0, 0)
  return c
}

/** Silueta exterior, ampliada como el margen de un acrílico y unida a la lengüeta de la base. */
function troquel(x: CanvasRenderingContext2D, lengueta: boolean): T.Vector2[] {
  const d = x.getImageData(0, 0, W, H).data, m = new Float32Array(M * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) m[j * M + i] = d[(Math.min(H - 1, Math.floor(((j + 0.5) * H) / N)) * W + Math.min(W - 1, Math.floor(((i + 0.5) * W) / M))) * 4 + 3] > 90 ? 1 : 0
  const R = 3, s = new Uint8Array((M + 2) * (N + 2)), K = M + 2
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) if (m[j * M + i]) for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= R * R + 1) { const q = i + a, w = j + b; if (q >= 0 && q < M && w >= 0 && w < N) s[(w + 1) * K + q + 1] = 1 }
  if (lengueta) for (let j = N - 5; j < N; j++) for (let i = Math.round(M * 0.2); i < M * 0.8; i++) s[(j + 1) * K + i + 1] = 1
  // Bordes dirigidos entre celda llena y vacía, encadenados en lazos; vale el más largo.
  const sig = new Map<string, [number, number][]>(), arista = (a: number, b: number, c: number, e: number) => { const k = `${a},${b}`, v = sig.get(k); if (v) v.push([c, e]); else sig.set(k, [[c, e]]) }
  for (let j = 1; j <= N; j++) for (let i = 1; i <= M; i++) if (s[j * K + i]) { if (!s[(j - 1) * K + i]) arista(i, j, i + 1, j); if (!s[j * K + i + 1]) arista(i + 1, j, i + 1, j + 1); if (!s[(j + 1) * K + i]) arista(i + 1, j + 1, i, j + 1); if (!s[j * K + i - 1]) arista(i, j + 1, i, j) }
  let mejor: [number, number][] = []
  while (sig.size) {
    const [ini] = sig.keys(), lazo: [number, number][] = []
    let k = ini
    for (;;) { const v = sig.get(k); if (!v) break; const q = v.pop()!; if (!v.length) sig.delete(k); lazo.push(q); k = `${q[0]},${q[1]}` }
    if (lazo.length > mejor.length) mejor = lazo
  }
  let v = mejor.map(([a, b]) => new T.Vector2(((a - 1) / M - 0.5) * PROP, 1 - (b - 1) / N))
  for (let n = 0; n < 4; n++) v = v.map((p, i) => { const a = v[(i + v.length - 1) % v.length], b = v[(i + 1) % v.length]; return new T.Vector2((a.x + p.x * 2 + b.x) / 4, (a.y + p.y * 2 + b.y) / 4) })
  return v.filter((_, i) => i % 3 === 0)
}

/** Relieve troquelado: el interior se abomba y el dibujo aporta el detalle fino. */
function relieve(x: CanvasRenderingContext2D): T.CanvasTexture {
  const w = W / 2, h = H / 2, [c, y] = lienzo(w, h)
  y.drawImage(x.canvas, 0, 0, w, h)
  const d = y.getImageData(0, 0, w, h), p = d.data, luz = new Float32Array(w * h), a = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) { a[i] = p[i * 4 + 3] / 255; luz[i] = ((p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11) / 255) * a[i] }
  let b = a
  for (let n = 0; n < 2; n++) for (const paso of [1, w]) { const o = new Float32Array(w * h), r = 7; for (let i = 0; i < w * h; i++) { let s = 0; for (let k = -r; k <= r; k++) s += b[Math.max(0, Math.min(w * h - 1, i + k * paso))]; o[i] = s / (r * 2 + 1) } b = o }
  const alt = luz.map((v, i) => v * 0.55 + b[i] * 1.7)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i, nx = (alt[j * w + Math.max(0, i - 1)] - alt[j * w + Math.min(w - 1, i + 1)]) * 2.6, ny = (alt[Math.max(0, j - 1) * w + i] - alt[Math.min(h - 1, j + 1) * w + i]) * 2.6, l = Math.hypot(nx, ny, 1); p[k * 4] = (nx / l) * 127 + 128; p[k * 4 + 1] = (-ny / l) * 127 + 128; p[k * 4 + 2] = 127 / l + 128; p[k * 4 + 3] = 255 }
  y.putImageData(d, 0, 0)
  return new T.CanvasTexture(c)
}

/**
 * Convierte una imagen en standee. La figura dibujada y las fotos con fondo liso o transparente se
 * troquelan por su silueta; cualquier otra foto se monta entera en un relicario ojival.
 */
export function recortar(img: HTMLImageElement, foto: boolean, color: string, conRelieve: boolean): Recorte {
  const [c, x] = lienzo()
  let contorno: T.Vector2[]
  const w = img.naturalWidth || W, h = img.naturalHeight || H, limpia = foto ? quitarFondo(img, Math.min(360, w), Math.min(360, w) * (h / w) | 0) : null
  if (!foto) { x.drawImage(img, 0, 0, W, H); contorno = troquel(x, true) }
  else if (limpia) { const k = Math.min((W * 0.96) / limpia.width, (H * 0.94) / limpia.height), a = limpia.width * k, b = limpia.height * k; x.drawImage(limpia, (W - a) / 2, H - b - 8, a, b); contorno = troquel(x, true) }
  else {
    const arco = (m: number, y0: number) => { x.beginPath(); ojiva(W - m * 2, H - (W - m * 2) * 0.866 - y0 - m, 0, 14).forEach((v, i) => x[i ? 'lineTo' : 'moveTo'](W / 2 + v.x, H - y0 - v.y)); x.closePath() }
    x.save(); arco(4, 0); x.clip()
    const f = x.createLinearGradient(0, 0, W, H); f.addColorStop(0, '#f4ead2'); f.addColorStop(0.3, color); f.addColorStop(0.75, '#3a2a18'); f.addColorStop(1, '#15100b'); x.fillStyle = f; x.fillRect(0, 0, W, H); x.restore()
    x.save(); arco(26, 78); x.clip()
    const k = Math.max((W - 52) / w, (H - 104) / h); x.drawImage(img, (W - w * k) / 2, 26 + (H - 104 - h * k) * 0.3, w * k, h * k)
    const s = x.createLinearGradient(0, H * 0.55, 0, H - 78); s.addColorStop(0, '#0000'); s.addColorStop(1, '#000a'); x.fillStyle = s; x.fillRect(0, 0, W, H); x.restore()
    arco(26, 78); x.lineWidth = 5; x.strokeStyle = '#0b0805'; x.stroke(); arco(14, 0); x.lineWidth = 3; x.strokeStyle = '#fff3d0aa'; x.stroke()
    // Cartela con remaches y rombos.
    x.fillStyle = '#120d08'; x.fillRect(48, H - 62, W - 96, 44); x.strokeStyle = color; x.lineWidth = 4; x.strokeRect(48, H - 62, W - 96, 44)
    x.fillStyle = color; for (const q of [-120, -60, 0, 60, 120]) { x.save(); x.translate(W / 2 + q, H - 40); x.rotate(Math.PI / 4); const l = q ? 9 : 14; x.fillRect(-l, -l, l * 2, l * 2); x.restore() }
    contorno = ojiva(PROP * 0.99, 0.985 - PROP * 0.866, 0, 14).map((v) => new T.Vector2(v.x, v.y))
  }
  // El color se extiende bajo el borde: sin esto, el filtrado dibuja un halo negro.
  const mapa = new T.CanvasTexture(c)
  mapa.colorSpace = T.SRGBColorSpace; mapa.anisotropy = 8
  const forma = new T.Shape(contorno)
  const placa = new T.ExtrudeGeometry(forma, { depth: 0.032, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -0.016)
  return { mapa, relieve: conRelieve ? relieve(x) : null, placa }
}
/** Lámina impresa por las dos caras del acrílico. */
export const lamina = () => { const a = new T.PlaneGeometry(PROP, 1).translate(0, 0.5, 0.0245), b = new T.PlaneGeometry(PROP, 1).rotateY(Math.PI).translate(0, 0.5, -0.0245); const uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); const g = mergeGeometries([a, b])!; a.dispose(); b.dispose(); return g }
export const ANCHO_STANDEE = PROP

/** Piezas de la peana, por material. Radio en pulgadas; el grosor es común a todas. */
export function peana(r: number, detalle: 0 | 1 | 2, grosor: number) {
  const seg = detalle > 1 ? 56 : detalle ? 36 : 24, torno = (ps: number[][]) => preparar(new T.LatheGeometry(ps.map(([a, b]) => new T.Vector2(a, b)), seg)), az = azarDe(r.toFixed(2)), junta = (gs: T.BufferGeometry[]) => { const g = mergeGeometries(gs)!; gs.forEach((x) => x.dispose()); return g }
  const pon = (g: T.BufferGeometry, m: T.Matrix4) => preparar(g).applyMatrix4(m), G = grosor
  const canto: T.BufferGeometry[] = [torno([[0, 0], [r * 0.97, 0], [r, 0.03], [r, G * 0.3], [r * 0.965, G * 0.4], [r * 0.965, G * 0.56], [r * 0.99, G * 0.62]])]
  const aro: T.BufferGeometry[] = [torno([[r * 0.99, G * 0.62], [r, G * 0.72], [r * 0.985, G * 0.92], [r * 0.94, G], [r * 0.875, G], [r * 0.855, G * 0.9], [r * 0.85, G * 0.72]])]
  const n = Math.round(r * 26)
  if (detalle) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; canto.push(pon(caja(0.03, G * 0.17, 0.035, 0.008), en(Math.cos(a) * r * 0.968, G * 0.48, Math.sin(a) * r * 0.968, 0, -a))) }
  if (detalle > 1) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; aro.push(pon(new T.SphereGeometry(0.022, 7, 4), en(Math.cos(a) * r * 0.91, G, Math.sin(a) * r * 0.91))) }
  // Escena de la peana: losas partidas y cascotes, bajos para no tapar el retrato.
  const tapa: T.BufferGeometry[] = [pon(new T.CylinderGeometry(r * 0.855, r * 0.855, 0.03, seg), en(0, G * 0.72, 0))]
  if (detalle) {
    const p = r * 0.46
    for (let i = -2; i <= 1; i++) for (let j = -2; j <= 1; j++) { const x = (i + 0.5) * p, z = (j + 0.5) * p; if (Math.hypot(x, z) + p * 0.52 < r * 0.93) tapa.push(pon(caja(p - 0.025, 0.045, p - 0.025, 0.012), en(x, G * 0.8 + az() * 0.012, z, (az() - 0.5) * 0.09, (az() - 0.5) * 0.1, (az() - 0.5) * 0.09))) }
    for (let i = 0; i < (detalle > 1 ? 9 : 4); i++) { const a = az() * 6.28, q = r * (0.55 + az() * 0.24), t = 0.025 + az() * 0.04; tapa.push(pon(cascote(az, t), en(Math.cos(a) * q, G * 0.86, Math.sin(a) * q, az() * 3, az() * 3))) }
  }
  // Mordaza que sujeta la lengüeta del standee.
  const mordaza = [pon(caja(r * 1.02, 0.085, 0.045, 0.012), en(0, G * 0.98, 0.075)), pon(caja(r * 1.02, 0.085, 0.045, 0.012), en(0, G * 0.98, -0.075)), ...[-1, 1].map((s) => pon(caja(0.06, 0.12, 0.21, 0.015), en(s * r * 0.52, G * 0.98, 0)))]
  return { canto: junta(canto), aro: junta(aro), tapa: junta(tapa), mordaza: junta(mordaza) }
}
