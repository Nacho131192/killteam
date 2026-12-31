/**
 * Forja los suelos y materiales del tablero 3D en alta definición: color, relieve y «orm»
 * (oclusión en rojo, rugosidad en verde y metal en azul). Todo es dibujo propio y repetible.
 * Uso: node herramientas/forjar-tablero.mjs [losa|placa|lodo|sillar|chapa…]
 */
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

const SALIDA = fileURLToPath(new URL('../public/arte/', import.meta.url))
const azar = (semilla) => { let s = (semilla * 2654435761) >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) }
const tope = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mezcla = (a, b, t) => a + (b - a) * t, escalon = (a, b, x) => { const t = tope((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Ruido de valor con octavas que encaja en los bordes. */
function ruido(w, h, celda, semilla, octavas = 4, ganancia = 0.5) {
  const out = new Float32Array(w * h); let amp = 1, total = 0
  for (let o = 0; o < octavas; o++) {
    const nx = Math.max(1, Math.round(w / celda) << o), ny = Math.max(1, Math.round(h / celda) << o)
    if (nx > w) break
    const r = azar(semilla + o * 977), g = Float32Array.from({ length: nx * ny }, () => r()), I = new Int32Array(w), J = new Int32Array(w), S = new Float32Array(w)
    for (let x = 0; x < w; x++) { const f = (x / w) * nx, a = Math.floor(f), t = f - a; I[x] = a % nx; J[x] = (a + 1) % nx; S[x] = t * t * (3 - 2 * t) }
    for (let y = 0; y < h; y++) {
      const f = (y / h) * ny, a = Math.floor(f), t = f - a, sy = t * t * (3 - 2 * t), A = (a % ny) * nx, B = ((a + 1) % ny) * nx
      for (let x = 0, k = y * w; x < w; x++, k++) { const s = S[x], p = g[A + I[x]], q = g[B + I[x]]; out[k] += amp * mezcla(p + (g[A + J[x]] - p) * s, q + (g[B + J[x]] - q) * s, sy) }
    }
    total += amp; amp *= ganancia
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}
const svg = (w, h, c) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${c}</svg>`)
async function gris(w, h, c, blur = 0, fondo = '#000') {
  let s = sharp(svg(w, h, `<rect width="${w}" height="${h}" fill="${fondo}"/>${c}`), { limitInputPixels: false }).removeAlpha().greyscale()
  if (blur > 0.3) s = s.blur(blur)
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true })
  return Float32Array.from({ length: w * h }, (_, i) => data[i * info.channels] / 255)
}
const difumina = async (w, h, H, radio) => { const b = await sharp(Buffer.from(Uint8Array.from(H, (v) => tope(v) * 255)), { raw: { width: w, height: h, channels: 1 } }).blur(radio).toColourspace('b-w').raw().toBuffer(); return Float32Array.from(b, (v) => v / 255) }
function normales(w, h, H, fuerza) {
  const o = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) { const a = ((y + h - 1) % h) * w, b = ((y + 1) % h) * w, c = y * w
    for (let x = 0; x < w; x++) { const l = x ? x - 1 : w - 1, r = x < w - 1 ? x + 1 : 0, nx = (H[c + l] - H[c + r]) * fuerza, ny = (H[a + x] - H[b + x]) * fuerza, n = Math.hypot(nx, ny, 1), i = (c + x) * 3; o[i] = (nx / n) * 127 + 128; o[i + 1] = (-ny / n) * 127 + 128; o[i + 2] = 127 / n + 128 } }
  return o
}
const pinta = (w, h, f) => { const o = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { const c = f(i); o[i * 3] = tope(c[0]) * 255; o[i * 3 + 1] = tope(c[1]) * 255; o[i * 3 + 2] = tope(c[2]) * 255 } return o }
async function guardar(n, w, h, rgb, calidad) { const i = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: calidad, effort: 5 }).toFile(`${SALIDA}${n}.webp`); console.log(n.padEnd(14), `${w}×${h}`, `${Math.round(i.size / 1024)} KB`)
  // Media resolución para móviles y equipos modestos.
  if (n.endsWith('-hd')) await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).resize(w / 2, h / 2).webp({ quality: calidad, effort: 5 }).toFile(`${SALIDA}${n.slice(0, -3)}.webp`)
}
/** Junta color, relieve y orm. `mat(i, a, b, f, H, ao)` devuelve { c, rug, met }. */
async function componer(n, w, h, H, fuerza, mat, sufijo = '') {
  const cerca = await difumina(w, h, H, 5), lejos = await difumina(w, h, H, 18), ao = H.map((v, i) => tope(1 - Math.max(0, cerca[i] - v) * 2.2 - Math.max(0, lejos[i] - v) * 1.1, 0.15)), ms = new Array(3)
  const C = Buffer.alloc(w * h * 3), O = Buffer.alloc(w * h * 3)
  for (let i = 0; i < w * h; i++) { const m = mat(i, ao[i], H[i] - cerca[i]); for (let k = 0; k < 3; k++) C[i * 3 + k] = tope(m.c[k]) * 255; O[i * 3] = ao[i] * 255; O[i * 3 + 1] = tope(m.rug) * 255; O[i * 3 + 2] = tope(m.met) * 255 }
  void ms
  await Promise.all([guardar(`t-${n}${sufijo}`, w, h, C, 74), guardar(`n-${n}${sufijo}`, w, h, normales(w, h, H, fuerza), 78), guardar(`o-${n}${sufijo}`, w, h, O, 66)])
}
const W = 2400, A = 1760, P = 80
const grieta = (r, x, y, l, an) => { let d = `M${x} ${y}`, g = r() * 6.28; const n = 5 + Math.floor(r() * 6); for (let i = 0; i < n; i++) { g += (r() - 0.5) * 1.3; x += Math.cos(g) * l / n; y += Math.sin(g) * l / n; d += `L${x.toFixed(1)} ${y.toFixed(1)}` } return `<path d="${d}" fill="none" stroke="#000" stroke-width="${an}" stroke-linejoin="round" stroke-opacity=".85"/>` }
const ngono = (x, y, r, n, g = 0) => Array.from({ length: n }, (_, i) => `${(x + Math.cos(g + (i / n) * 6.2832) * r).toFixed(1)},${(y + Math.sin(g + (i / n) * 6.2832) * r).toFixed(1)}`).join(' ')
const remache = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 1.5}" fill="#3c3c3c"/><circle cx="${x}" cy="${y}" r="${r}" fill="#dcdcdc"/><circle cx="${x - r * 0.2}" cy="${y - r * 0.2}" r="${r * 0.5}" fill="#fff"/>`

const piezas = {
  /** Nave de catedral: losas grandes, cenefas con incrustación de latón y rosetones gastados. */
  async losa() {
    const r = azar(5), L = 160; let s = '', lat = '', g = ''
    for (let y = 0; y < A; y += L) for (let x = 0; x < W; x += L) {
      const v = 128 + r() * 44, i = x / L, j = y / L, cruz = i === 7 || j === 5, t = r()
      if (cruz) {
        // Cenefa de la nave: losa octogonal con cuadrado y filete de latón.
        s += `<rect x="${x + 3}" y="${y + 3}" width="${L - 6}" height="${L - 6}" fill="rgb(${v - 26},${v - 26},${v - 26})"/><polygon points="${ngono(x + 80, y + 80, 74, 8, 0.3927)}" fill="#1c1c1c"/><polygon points="${ngono(x + 80, y + 80, 70, 8, 0.3927)}" fill="rgb(${v + 14},${v + 14},${v + 14})"/>`
        const q = `<circle cx="${x + 80}" cy="${y + 80}" r="46" fill="none" stroke="#fff" stroke-width="6"/>${[0, 45, 90, 135].map((a) => `<path transform="rotate(${a} ${x + 80} ${y + 80})" d="M${x + 80} ${y + 38}L${x + 87} ${y + 72}L${x + 80} ${y + 80}L${x + 73} ${y + 72}ZM${x + 80} ${y + 122}L${x + 87} ${y + 88}L${x + 80} ${y + 80}L${x + 73} ${y + 88}Z" fill="#fff"/>`).join('')}`
        lat += q; s += q.replaceAll('#fff', '#8a8a8a')
      } else if (t < 0.26) for (const [a, b] of [[0, 0], [80, 0], [0, 80], [80, 80]]) { const u = v + r() * 40 - 20; s += `<rect x="${x + a + 2.5}" y="${y + b + 2.5}" width="75" height="75" rx="3" fill="rgb(${u},${u},${u})"/>` }
      else if (t < 0.42) for (const b of [0, 80]) { const u = v + r() * 36 - 18; s += `<rect x="${x + 2.5}" y="${y + b + 2.5}" width="155" height="75" rx="3" fill="rgb(${u},${u},${u})"/>` }
      else s += `<rect x="${x + 2.5}" y="${y + 2.5}" width="155" height="155" rx="4" fill="rgb(${v},${v},${v})"/>${t > 0.86 ? `<rect x="${x + 20}" y="${y + 20}" width="120" height="120" fill="none" stroke="#565656" stroke-width="4"/>` : ''}`
      if (r() < 0.3) g += grieta(r, x + r() * L, y + r() * L, 90 + r() * 120, 1.6 + r() * 1.8)
      if (r() < 0.16) { const a = x + (r() < 0.5 ? 0 : L), b = y + (r() < 0.5 ? 0 : L); g += `<polygon points="${ngono(a, b, 10 + r() * 18, 5 + Math.floor(r() * 3), r() * 6)}" fill="#0c0c0c" fill-opacity=".8"/>` }
    }
    const [base, lt, a, b, f] = [await gris(W, A, s + g, 1), await gris(W, A, lat, 0.7), ruido(W, A, 420, 17, 6), ruido(W, A, 46, 91, 5), ruido(W, A, 5, 7, 2)]
    const H = base.map((v, i) => v * 0.7 + (a[i] - 0.5) * 0.22 + (b[i] - 0.5) * 0.24 + (f[i] - 0.5) * 0.07)
    await componer('losa', W, A, H, 5.5, (i, ao, alza) => {
      const junta = 1 - escalon(0.1, 0.3, base[i]), v = 0.2 + a[i] * 0.12 + b[i] * 0.13 + (base[i] - 0.5) * 0.16 + tope(alza * 1.4, 0, 0.1), hum = escalon(0.52, 0.66, a[i]), l = lt[i] * escalon(0.36, 0.5, b[i] + 0.06), holl = escalon(0.56, 0.72, b[i] * 0.5 + a[i] * 0.5), k = (1 - junta * 0.62) * (0.62 + ao * 0.38) * (1 - holl * 0.35) * (1 - hum * 0.18)
      const piedra = [v * k, v * 0.94 * k, v * 0.85 * k]
      return { c: [mezcla(piedra[0], 0.5, l), mezcla(piedra[1], 0.35, l), mezcla(piedra[2], 0.15, l)], rug: mezcla(mezcla(0.86, 0.4, hum) + junta * 0.1 + (f[i] - 0.5) * 0.12, 0.36, l), met: l * 0.9 }
    }, '-hd')
  },
  /** Cubierta industrial: chapa estriada, rejillas, canalones y franjas de aviso. */
  async placa() {
    const r = azar(9), X = 240, Y = 220; let s = '', av = '', hue = '', g = ''
    for (let y = 0; y < A; y += Y) for (let x = 0; x < W; x += X) {
      const i = x / X, j = y / Y, t = (i * 7 + j * 5) % 9, v = 132 + r() * 24
      s += `<rect x="${x + 3}" y="${y + 3}" width="${X - 6}" height="${Y - 6}" fill="rgb(${v},${v},${v})"/>`
      if (t === 0 || t === 5) { // Rejilla con hueco debajo
        s += `<rect x="${x + 26}" y="${y + 26}" width="${X - 52}" height="${Y - 52}" fill="#a8a8a8"/><rect x="${x + 34}" y="${y + 34}" width="${X - 68}" height="${Y - 68}" fill="#050505"/>`; hue += `<rect x="${x + 34}" y="${y + 34}" width="${X - 68}" height="${Y - 68}" fill="#fff"/>`
        for (let k = 0; k < 11; k++) { const b = `<rect x="${x + 38 + k * 15}" y="${y + 34}" width="7" height="${Y - 68}" fill="#8d8d8d"/>`; s += b; hue += b.replace('#8d8d8d', '#000') } for (const k of [0.33, 0.66]) { const b = `<rect x="${x + 34}" y="${y + 34 + (Y - 68) * k}" width="${X - 68}" height="8" fill="#a0a0a0"/>`; s += b; hue += b.replace('#a0a0a0', '#000') }
      } else if (t === 2 || t === 7) { // Chapa lisa en dos hojas, con costura soldada
        s += `<rect x="${x + 16}" y="${y + 16}" width="${X - 32}" height="${Y / 2 - 20}" fill="#7c7c7c"/><rect x="${x + 16}" y="${y + Y / 2 + 4}" width="${X - 32}" height="${Y / 2 - 20}" fill="#8a8a8a"/>${Array.from({ length: 16 }, (_, k) => `<circle cx="${x + 22 + k * 13}" cy="${y + Y / 2}" r="5" fill="#b4b4b4"/>`).join('')}`
      } else { // Estriado en espiga
        s += `<rect x="${x + 16}" y="${y + 16}" width="${X - 32}" height="${Y - 32}" fill="#747474"/>`
        for (let a = 0; a < 9; a++) for (let b = 0; b < 8; b++) s += `<ellipse cx="${x + 28 + a * 23}" cy="${y + 28 + b * 23.4}" rx="9" ry="2.6" fill="#a6a6a6" transform="rotate(${(a + b) % 2 ? 45 : -45} ${x + 28 + a * 23} ${y + 28 + b * 23.4})"/>`
      }
      for (const [a, b] of [[10, 10], [X - 10, 10], [10, Y - 10], [X - 10, Y - 10], [X / 2, 10], [X / 2, Y - 10]]) s += remache(x + a, y + b, 4.4)
      if (t === 3) for (let k = -10; k < 16; k++) av += `<path d="M${x + k * 28} ${y + Y - 40}l14 0l-22 24l-14 0Z" fill="#fff"/>`
      if (r() < 0.55) g += `<path d="M${x + r() * X} ${y + r() * Y}l${(r() - 0.5) * 220} ${(r() - 0.5) * 60}" stroke="#4e4e4e" stroke-width="1.3"/>`
    }
    // Las franjas se recortan a su chapa.
    const corte = `<clipPath id="k">${Array.from({ length: 80 }, (_, n) => { const i = n % 10, j = Math.floor(n / 10); return `<rect x="${i * X + 16}" y="${j * Y + 16}" width="${X - 32}" height="${Y - 32}"/>` }).join('')}</clipPath>`
    const [base, pin, hu, a, b, f, v2] = [await gris(W, A, s + g, 0.9), await gris(W, A, `${corte}<g clip-path="url(#k)">${av}</g>`, 0.6), await gris(W, A, hue, 0.5), ruido(W, A, 330, 23, 6), ruido(W, A, 40, 61, 5), ruido(W, A, 4, 7, 2), ruido(W, A, 120, 33, 5)]
    const H = base.map((v, i) => v * 0.8 + (b[i] - 0.5) * 0.1 + (f[i] - 0.5) * 0.03)
    await componer('placa', W, A, H, 6.5, (i, ao, alza) => {
      const o = escalon(0.54, 0.68, a[i] * 0.6 + b[i] * 0.4 + (0.5 - ao) * 0.1), ace = escalon(0.63, 0.7, v2[i]), filo = tope(alza * 5) * escalon(0.4, 0.55, b[i]), p = pin[i] * escalon(0.42, 0.52, b[i] * 0.6 + v2[i] * 0.4 + 0.04), k = (0.45 + ao * 0.55) * (1 - hu[i] * 0.86) * (1 - ace * 0.42), g0 = 0.23 + b[i] * 0.12 + (base[i] - 0.5) * 0.1
      let c = [g0 * 0.95, g0, g0 * 1.07]; c = [mezcla(c[0], 0.56, p), mezcla(c[1], 0.38, p), mezcla(c[2], 0.06, p)]
      const ox = [0.3 + f[i] * 0.1, 0.135 + f[i] * 0.05, 0.06]; c = c.map((q, n) => mezcla(mezcla(q, ox[n], o * 0.85), [0.5, 0.52, 0.55][n], filo * 0.7) * k)
      return { c, rug: mezcla(mezcla(0.52 + (f[i] - 0.5) * 0.2, 0.92, o), 0.28, Math.max(filo * 0.6, ace * 0.85)), met: tope(0.72 - o * 0.7 - p * 0.55 + filo * 0.3) * (1 - hu[i]) }
    }, '-hd')
  },
  /** Trinchera: barro con cráteres, charcos, tablones y restos. */
  async lodo() {
    const r = azar(31); let s = '', mad = '', pie = '', cr = ''
    for (let n = 0; n < 11; n++) { const x = r() * W, y = r() * A, q = 40 + r() * 80; cr += `<circle cx="${x}" cy="${y}" r="${q * 1.25}" fill="#fff" fill-opacity=".34"/><circle cx="${x}" cy="${y}" r="${q}" fill="#000" fill-opacity=".62"/>` }
    for (let n = 0; n < 420; n++) { const x = r() * W, y = r() * A, q = 3 + r() * r() * 17; pie += `<polygon points="${ngono(x, y, q, 5 + Math.floor(r() * 3), r() * 6)}" fill="rgb(${150 + r() * 90},0,0)"/>` }
    for (const [x, y, g, n] of [[330, 420, 14, 13], [1640, 1290, -9, 15], [1980, 330, 62, 10], [560, 1420, -38, 9]]) mad += `<g transform="translate(${x} ${y}) rotate(${g})"><rect x="-8" y="16" width="${n * 27}" height="13" fill="#8a8a8a"/><rect x="-8" y="96" width="${n * 27}" height="13" fill="#8a8a8a"/>${Array.from({ length: n }, (_, k) => { const v = 165 + r() * 70, a = (r() - 0.5) * 14; return r() < 0.1 ? '' : `<rect x="${k * 27}" y="${a}" width="22" height="${124 + (r() - 0.5) * 14}" fill="rgb(${v},${v},${v})" transform="rotate(${(r() - 0.5) * 5} ${k * 27} 60)"/><circle cx="${k * 27 + 11}" cy="22" r="2.6" fill="#333"/><circle cx="${k * 27 + 11}" cy="102" r="2.6" fill="#333"/>` }).join('')}</g>`
    for (const [y, d] of [[640, 60], [1010, -80]]) for (const q of [0, 92]) s += `<path d="M-20 ${y + q}C600 ${y + q + d} 1300 ${y + q - d} ${W + 20} ${y + q + d / 2}" fill="none" stroke="#fff" stroke-width="44" stroke-dasharray="15 9" stroke-opacity=".5"/>`
    const [hue, tab, pi, ro, a, b, f] = [await gris(W, A, cr, 16, '#808080'), await gris(W, A, mad, 0.8), await gris(W, A, pie.replace(/rgb\((\d+)[^)]*\)/g, (_, v) => `rgb(${Math.round(v)},${Math.round(v)},${Math.round(v)})`), 1.4), await gris(W, A, s, 2), ruido(W, A, 360, 55, 6), ruido(W, A, 60, 71, 5, 0.6), ruido(W, A, 6, 12, 2)]
    const suelo = hue.map((v, i) => (v - 0.5) * 0.9 + a[i] * 0.55 + (b[i] - 0.5) * 0.34 - ro[i] * 0.1), AG = 0.1
    const H = suelo.map((v, i) => Math.max(AG, v + 0.02) + (v > AG ? (f[i] - 0.5) * 0.05 + pi[i] * 0.13 : 0) + tab[i] * 0.24)
    await componer('lodo', W, A, H, 7.5, (i, ao, alza) => {
      const ag = (1 - escalon(AG - 0.01, AG + 0.05, suelo[i])) * (tab[i] > 0.1 ? 0 : 1), hum = 1 - escalon(AG, AG + 0.22, suelo[i]), v = 0.17 + b[i] * 0.17 + a[i] * 0.09 + tope(alza, 0, 0.06), k = (0.5 + ao * 0.5) * (1 - hum * 0.42), t = escalon(0.2, 0.5, tab[i]), p = escalon(0.25, 0.5, pi[i]) * (1 - t)
      let c = [v * 1.12, v * 0.9, v * 0.62]; const m = 0.12 + tab[i] * 0.16 + f[i] * 0.06, q = 0.2 + b[i] * 0.16
      c = [mezcla(mezcla(c[0], q, p), m * 1.05, t), mezcla(mezcla(c[1], q * 0.96, p), m * 0.83, t), mezcla(mezcla(c[2], q * 0.88, p), m * 0.6, t)].map((x) => x * k)
      return { c: [mezcla(c[0], 0.035, ag * 0.8), mezcla(c[1], 0.038, ag * 0.8), mezcla(c[2], 0.036, ag * 0.8)], rug: mezcla(mezcla(0.95, 0.55, hum * (1 - t)), 0.07, ag), met: 0 }
    }, '-hd')
  },
  /** Sillería repetible para muros, pilares y ruinas. */
  async sillar() {
    const s = 1024, r = azar(77); let c = '', g = ''
    for (let j = 0; j < 8; j++) { const x0 = -(j % 2) * 90 - 20, y = j * 128; let x = x0; while (x < x0 + s - 1) { const q0 = 150 + r() * 130, an = x0 + s - x - q0 < 150 ? x0 + s - x : q0, v = 128 + r() * 62; for (const d of [0, s, -s]) c += `<rect x="${x + d + 3}" y="${y + 3}" width="${an - 6}" height="122" rx="${5 + r() * 7}" fill="rgb(${v},${v},${v})"/>`; if (r() < 0.4) g += grieta(r, x + r() * an, y + r() * 120, 60 + r() * 90, 1.6); if (r() < 0.35) g += `<polygon points="${ngono(x + (r() < 0.5 ? 6 : an - 6), y + (r() < 0.5 ? 6 : 120), 10 + r() * 16, 6, r() * 6)}" fill="#101010" fill-opacity=".85"/>`; x += an } }
    const [p, a, b, f] = [await gris(s, s, c + g, 1.8, '#161616'), ruido(s, s, 256, 61, 6), ruido(s, s, 40, 67, 5, 0.6), ruido(s, s, 5, 5, 2)]
    const pic = b.map((v) => 1 - escalon(0.24, 0.36, v)), H = p.map((v, i) => v * 0.72 + (a[i] - 0.5) * 0.24 + (b[i] - 0.5) * 0.42 + (f[i] - 0.5) * 0.08 - pic[i] * 0.12)
    await componer('sillar', s, s, H, 5, (i, ao, alza) => { const jun = 1 - escalon(0.12, 0.34, p[i]), v = (0.36 + a[i] * 0.16 + b[i] * 0.16 + (p[i] - 0.5) * 0.2 + tope(alza, 0, 0.1)) * (1 - jun * 0.55) * (0.55 + ao * 0.45); return { c: [v, v * 0.945, v * 0.86], rug: 0.86 + (f[i] - 0.5) * 0.16, met: 0 } })
  },
  /** Chapa remachada repetible. Gris: el óxido y el desgaste los pone el sombreador. */
  async chapa() {
    const s = 1024, r = azar(19); let c = '', g = ''
    const hojas = [[0, 0, 512, 340], [512, 0, 512, 200], [512, 200, 512, 312], [0, 340, 300, 344], [300, 340, 212, 172], [300, 512, 380, 260], [680, 512, 344, 260], [0, 684, 300, 340], [300, 772, 340, 252], [640, 772, 384, 252]]
    for (const [x, y, w, h] of hojas) { const v = 120 + r() * 46; c += `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="rgb(${v},${v},${v})"/><rect x="${x + 7}" y="${y + 7}" width="${w - 14}" height="${h - 14}" fill="none" stroke="rgb(${v + 22},${v + 22},${v + 22})" stroke-width="4"/>`; for (let k = 22; k < w - 10; k += 64) c += remache(x + k, y + 18, 5) + remache(x + k, y + h - 18, 5); if (r() < 0.5) c += Array.from({ length: 6 }, (_, k) => `<rect x="${x + w / 2 - 50}" y="${y + h / 2 - 34 + k * 13}" width="100" height="6" rx="3" fill="#1a1a1a"/>`).join('') }
    for (let n = 0; n < 130; n++) g += `<path d="M${r() * s} ${r() * s}l${(r() - 0.5) * 190} ${(r() - 0.5) * 50}" stroke="#${r() < 0.5 ? 'c8c8c8' : '555555'}" stroke-width="${0.6 + r()}" stroke-opacity=".6"/>`
    const [p, a, b, f] = [await gris(s, s, c + g, 0.9), ruido(s, s, 256, 41, 6), ruido(s, s, 34, 47, 5), ruido(s, s, 4, 5, 2)]
    const H = p.map((v, i) => v * 0.8 + (b[i] - 0.5) * 0.14 + (f[i] - 0.5) * 0.04)
    await componer('chapa', s, s, H, 5, (i, ao, alza) => { const v = (0.4 + b[i] * 0.18 + (p[i] - 0.5) * 0.3 + tope(alza * 1.6, 0, 0.2)) * (0.45 + ao * 0.55); return { c: [v * 0.98, v, v * 1.03], rug: 0.5 + (b[i] - 0.5) * 0.5 + (f[i] - 0.5) * 0.14, met: 1 } })
  },
}
const pedidas = process.argv.slice(2)
for (const [n, f] of Object.entries(piezas)) if (!pedidas.length || pedidas.includes(n)) await f()
