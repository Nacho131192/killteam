/**
 * Forja las texturas de la interfaz a partir de mapas de altura dibujados en SVG.
 * Cada pieza se ilumina como metal, piedra o vitela y se guarda en public/arte.
 * Uso: node herramientas/forjar-texturas.mjs [nombre…]
 */
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SALIDA = fileURLToPath(new URL('../public/arte/', import.meta.url))
mkdirSync(SALIDA, { recursive: true })

/* ── ruido repetible y que encaja en bordes ── */
function azar(semilla) { let s = semilla >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
function ruido(w, h, celda, semilla, octavas = 4) {
  const out = new Float32Array(w * h); let amp = 1, total = 0
  for (let o = 0; o < octavas; o++) {
    const nx = Math.max(1, Math.round(w / celda) << o), ny = Math.max(1, Math.round(h / celda) << o), r = azar(semilla + o * 977)
    const g = Float32Array.from({ length: nx * ny }, () => r())
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * ny, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = (y0 % ny) * nx, b = ((y0 + 1) % ny) * nx
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * nx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), i = x0 % nx, j = (x0 + 1) % nx
        out[y * w + x] += amp * ((g[a + i] * (1 - sx) + g[a + j] * sx) * (1 - sy) + (g[b + i] * (1 - sx) + g[b + j] * sx) * sy)
      }
    }
    total += amp; amp *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}
const svg = (w, h, c) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${c}</svg>`)
/** SVG en grises → alturas 0..1, con desenfoque opcional para redondear cantos. */
async function alturas(w, h, contenido, desenfoque = 0) {
  let s = sharp(svg(w, h, `<rect width="${w}" height="${h}" fill="#000"/>${contenido}`)).removeAlpha().greyscale()
  if (desenfoque > 0.3) s = s.blur(desenfoque)
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true })
  return Float32Array.from({ length: w * h }, (_, i) => data[i * info.channels] / 255)
}
async function mascara(w, h, contenido) {
  const { data, info } = await sharp(svg(w, h, contenido)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return Uint8Array.from({ length: w * h }, (_, i) => data[i * info.channels + 3])
}
const mezcla = (a, b, t) => a + (b - a) * t
const tope = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

/** Ilumina un relieve. `material(i, x, y, h)` devuelve { c:[r,g,b], brillo, metal }. */
function iluminar(w, h, H, { relieve = 6, luz = [-0.45, -0.72, 0.62], material, enrolla = false, ambiente = 0.42, ao = null }) {
  const out = Buffer.alloc(w * h * 3), L = Math.hypot(...luz), l = luz.map((v) => v / L)
  const hv = [l[0], l[1], l[2] + 1], hl = Math.hypot(...hv), m = hv.map((v) => v / hl)
  const lee = (x, y) => H[(enrolla ? (y + h) % h : tope(y, 0, h - 1)) * w + (enrolla ? (x + w) % w : tope(x, 0, w - 1))]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    let nx = (lee(x - 1, y) - lee(x + 1, y)) * relieve, ny = (lee(x, y - 1) - lee(x, y + 1)) * relieve
    const n = Math.hypot(nx, ny, 1); nx /= n; ny /= n; const nz = 1 / n
    const dif = Math.max(0, nx * l[0] + ny * l[1] + nz * l[2]), esp = Math.max(0, nx * m[0] + ny * m[1] + nz * m[2])
    const { c, brillo, metal } = material(i, x, y, H[i])
    const s = brillo ? Math.pow(esp, 6 + brillo * 60) * (0.15 + brillo * 0.9) : 0, o = ao ? ao[i] : 1
    for (let k = 0; k < 3; k++) {
      const base = c[k] * (ambiente + dif * 0.95) * o
      out[i * 3 + k] = tope((base + s * mezcla(1, c[k] * 2.2, metal) * o) * 255, 0, 255)
    }
  }
  return out
}
async function oclusion(w, h, H, radio, fuerza) {
  const b = await sharp(Buffer.from(Uint8Array.from(H, (v) => tope(v) * 255)), { raw: { width: w, height: h, channels: 1 } }).blur(radio).toColourspace('b-w').raw().toBuffer()
  return Float32Array.from(H, (v, i) => tope(1 - Math.max(0, b[i] / 255 - v) * fuerza, 0.12, 1))
}
async function guardar(nombre, w, h, rgb, { alfa = null, calidad = 82, ancho = null } = {}) {
  let s = sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
  if (alfa) s = s.joinChannel(Buffer.from(alfa), { raw: { width: w, height: h, channels: 1 } })
  if (ancho) s = sharp(await s.png().toBuffer()).resize(ancho)
  const i = await s.webp({ quality: calidad, alphaQuality: 90, effort: 6 }).toFile(`${SALIDA}${nombre}.webp`)
  console.log(nombre.padEnd(18), `${i.width}×${i.height}`, `${Math.round(i.size / 1024)} KB`)
}
/** Hierro viejo: gris azulado con óxido en los fondos y cantos pulidos. */
function hierro(w, h, H, semilla, { oxido = 0.5, claro = 1 } = {}) {
  const a = ruido(w, h, 90, semilla, 5), b = ruido(w, h, 14, semilla + 5, 3), f = ruido(w, h, 3, semilla + 9, 1)
  return (i) => {
    const o = tope((a[i] - 0.5) * 4 + (b[i] - 0.5) * 1.6 - H[i] * 0.55 + oxido - 0.2), g = (0.16 + b[i] * 0.07 + (f[i] - 0.5) * 0.05 + H[i] * 0.1) * claro
    return { c: [mezcla(g * 0.98, 0.235 * (0.6 + b[i] * 0.7), o * 0.66), mezcla(g, 0.128 * (0.6 + b[i] * 0.7), o * 0.66), mezcla(g * 1.05, 0.078 * (0.6 + b[i] * 0.7), o * 0.66)], brillo: tope(0.35 + H[i] * 0.45 - o * 0.5), metal: 0.5 }
  }
}
const remache = (x, y, r) => `<radialGradient id="r${x}_${y}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="#ddd"/><stop offset="1" stop-color="#777"/></radialGradient><circle cx="${x}" cy="${y}" r="${r * 1.35}" fill="#3a3a3a"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#r${x}_${y})"/>`
const conRuido = (H, w, h, semilla, k, celda = 10) => { const n = ruido(w, h, celda, semilla, 4); return H.map((v, i) => v + (n[i] - 0.5) * k) }

const piezas = {
  async hierro() {
    const w = 512, h = 512, n = ruido(w, h, 60, 3, 6), g = ruido(w, h, 5, 8, 2)
    const H = n.map((v, i) => v * 0.7 + g[i] * 0.14)
    await guardar('hierro', w, h, iluminar(w, h, H, { relieve: 5, enrolla: true, material: hierro(w, h, H, 11, { oxido: 0.32, claro: 0.62 }), ambiente: 0.5 }), { calidad: 68 })
  },
  async vitela() {
    const w = 640, h = 640, a = ruido(w, h, 160, 21, 5), b = ruido(w, h, 22, 27, 4), f = ruido(w, h, 3, 31, 2)
    const H = a.map((v, i) => v * 0.35 + b[i] * 0.2 + f[i] * 0.1)
    await guardar('vitela', w, h, iluminar(w, h, H, {
      relieve: 1.5, enrolla: true, ambiente: 0.6, luz: [-0.4, -0.5, 1],
      material: (i) => { const m = tope((a[i] - 0.42) * 2.4), p = tope((b[i] - 0.62) * 3); return { c: [mezcla(0.555, 0.47, m) - p * 0.07, mezcla(0.49, 0.395, m) - p * 0.075, mezcla(0.39, 0.29, m) - p * 0.07], brillo: 0, metal: 0 } },
    }), { calidad: 70 })
  },
  /** Marco de panel en 9 cortes: 96 px de esquina a doble densidad. */
  async marco() {
    const w = 384, h = 384, e = 384
    const esquina = `<path d="M8 8H128L104 40H84L72 60 60 72 40 84V104L8 128Z" fill="#b8b8b8"/><path d="M20 20H96L84 34H70L58 50 50 58 34 70V84L20 96Z" fill="#6a6a6a"/>${''}`
    const cuatro = [0, 90, 180, 270].map((g) => `<g transform="rotate(${g} ${e / 2} ${e / 2})">${esquina}</g>`).join('')
    const c = `<rect x="4" y="4" width="376" height="376" rx="6" fill="none" stroke="#5a5a5a" stroke-width="8"/><rect x="10" y="10" width="364" height="364" fill="none" stroke="#9c9c9c" stroke-width="10"/><rect x="21" y="21" width="342" height="342" fill="none" stroke="#444" stroke-width="5"/>${cuatro}${[[36, 36], [348, 36], [36, 348], [348, 348]].map(([x, y]) => remache(x, y, 9)).join('')}`
    const H = conRuido(await alturas(w, h, c, 1.1), w, h, 41, 0.1), ao = await oclusion(w, h, H, 6, 1.6)
    const alfa = await mascara(w, h, `<rect x="0" y="0" width="384" height="384" rx="8" fill="#fff"/><path d="M24 24H360V360H24Z" fill="#fff"/>`)
    const hueco = await mascara(w, h, `<path fill-rule="evenodd" d="M2 2H382V382H2ZM24 100 40 86 60 74 74 60 86 40 100 24H284L298 40 310 60 324 74 344 86 360 100V284L344 298 324 310 310 324 298 344 284 360H100L86 344 74 324 60 310 40 298 24 284Z" fill="#fff"/>`)
    for (let i = 0; i < alfa.length; i++) alfa[i] = hueco[i]
    await guardar('marco', w, h, iluminar(w, h, H, { relieve: 7, ao, material: hierro(w, h, H, 43, { oxido: 0.38, claro: 1.35 }) }), { alfa, calidad: 86 })
  },
  /** Aro de medallón. Gris neutro: el color lo pone CSS con el tono de cada bando. */
  async aro() {
    const w = 384, h = 384, m = 192, puntas = Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} ${m} ${m})" d="M${m - 9} 26 ${m} 6 ${m + 9} 26Z" fill="#cfcfcf"/>`).join('')
    const perlas = Array.from({ length: 36 }, (_, i) => { const a = (i * Math.PI) / 18 + 0.087; return `<circle cx="${m + Math.cos(a) * 153}" cy="${m + Math.sin(a) * 153}" r="4.6" fill="#fff"/>` }).join('')
    const c = `${puntas}<circle cx="${m}" cy="${m}" r="158" fill="none" stroke="#8a8a8a" stroke-width="26"/><circle cx="${m}" cy="${m}" r="167" fill="none" stroke="#e8e8e8" stroke-width="7"/><circle cx="${m}" cy="${m}" r="141" fill="none" stroke="#e8e8e8" stroke-width="7"/>${perlas}${[0, 90, 180, 270].map((g) => `<g transform="rotate(${g} ${m} ${m})"><path d="M${m - 20} 24H${m + 20}L${m + 13} 56H${m - 13}Z" fill="#d6d6d6"/><path d="M${m} 28 ${m + 7} 40 ${m} 52 ${m - 7} 40Z" fill="#fff"/></g>`).join('')}`
    const H = conRuido(await alturas(w, h, c, 1), w, h, 51, 0.07), ao = await oclusion(w, h, H, 4, 1.3)
    const alfa = await mascara(w, h, `<path fill-rule="evenodd" d="M${m} 20a172 172 0 1 0 .1 0ZM${m} 55a137 137 0 1 1-.1 0Z" fill="#fff"/>${puntas.replaceAll('#cfcfcf', '#fff')}`)
    const n = ruido(w, h, 18, 55, 4)
    await guardar('aro', w, h, iluminar(w, h, H, { relieve: 6, ao, ambiente: 0.36, material: (i) => { const g = 0.44 + n[i] * 0.22 + H[i] * 0.16; return { c: [g, g, g], brillo: 0.6, metal: 0.4 } } }), { alfa, ancho: 256, calidad: 88 })
  },
  /** Barra forjada para el botón principal, en 9 cortes. */
  async lingote() {
    const w = 480, h = 144
    const c = `<path d="M40 8H440L472 72 440 136H40L8 72Z" fill="#8a8a8a"/><path d="M50 22H430L456 72 430 122H50L24 72Z" fill="#c4c4c4"/><path d="M56 32H424L444 72 424 112H56L36 72Z" fill="#9a9a9a"/>${remache(52, 72, 7)}${remache(428, 72, 7)}`
    const H = conRuido(await alturas(w, h, c, 1.6), w, h, 61, 0.1), ao = await oclusion(w, h, H, 5, 1.2), n = ruido(w, h, 26, 66, 5)
    const alfa = await mascara(w, h, `<path d="M40 8H440L472 72 440 136H40L8 72Z" fill="#fff"/>`)
    await guardar('lingote', w, h, iluminar(w, h, H, { relieve: 6, ao, material: (i) => { const g = 0.4 + n[i] * 0.22; return { c: [g, g, g], brillo: 0.5, metal: 0.4 } } }), { alfa, calidad: 86 })
  },
  /** Hoja del portón de la portada. La derecha se ilumina por separado para que la luz no se invierta. */
  async porton() {
    const w = 720, h = 1280
    const ojiva = (x, y, an, al, f, extra = '') => `<path d="M${x} ${y + al}V${y + an * 0.95}C${x} ${y + an * 0.42} ${x + an * 0.3} ${y + an * 0.1} ${x + an / 2} ${y}C${x + an * 0.7} ${y + an * 0.1} ${x + an} ${y + an * 0.42} ${x + an} ${y + an * 0.95}V${y + al}Z" ${extra} fill="${f}"/>`
    const traceria = (x, y, an, al) => {
      const cx = x + an / 2, k = an / 2 - 18
      return `${ojiva(x, y, an, al, '#9a9a9a')}${ojiva(x + 14, y + 20, an - 28, al - 34, '#2a2a2a')}
      ${ojiva(x + 22, y + an * 0.78, k - 2, al - an * 0.78 - 24, '#8e8e8e')}${ojiva(x + 32, y + an * 0.78 + 14, k - 22, al - an * 0.78 - 46, '#1a1a1a')}
      ${ojiva(cx + 4, y + an * 0.78, k - 4, al - an * 0.78 - 24, '#8e8e8e')}${ojiva(cx + 14, y + an * 0.78 + 14, k - 24, al - an * 0.78 - 46, '#1a1a1a')}
      <circle cx="${cx}" cy="${y + an * 0.55}" r="${an * 0.2}" fill="none" stroke="#a8a8a8" stroke-width="13"/>
      ${[0, 60, 120].map((g) => `<path transform="rotate(${g} ${cx} ${y + an * 0.55})" d="M${cx - an * 0.19} ${y + an * 0.55}H${cx + an * 0.19}" stroke="#949494" stroke-width="9"/>`).join('')}
      <circle cx="${cx}" cy="${y + an * 0.55}" r="${an * 0.06}" fill="#e0e0e0"/>`
    }
    const banda = (y) => `<rect x="0" y="${y}" width="${w}" height="66" fill="#8a8a8a"/><rect x="0" y="${y + 9}" width="${w}" height="48" fill="#6c6c6c"/>${Array.from({ length: 8 }, (_, i) => remache(48 + i * 89, y + 33, 13)).join('')}`
    const hoja = (izq) => {
      const canto = izq ? w - 58 : 0
      return `<rect width="${w}" height="${h}" fill="#4a4a4a"/>
      ${traceria(80, 40, 250, 440)}${traceria(370, 40, 250, 440)}
      ${traceria(80, 640, 250, 520)}${traceria(370, 640, 250, 520)}
      ${banda(520)}${banda(1196)}
      <rect x="${canto}" y="0" width="58" height="${h}" fill="#a4a4a4"/><rect x="${canto + 12}" y="0" width="34" height="${h}" fill="#7a7a7a"/>
      ${Array.from({ length: 14 }, (_, i) => remache(canto + 29, 46 + i * 92, 11)).join('')}`
    }
    for (const izq of [true, false]) {
      const H = conRuido(await alturas(w, h, hoja(izq), 1.7), w, h, 71, 0.09, 12), ao = await oclusion(w, h, H, 13, 2.1)
      // Luz que escapa por la rendija central.
      const mat = hierro(w, h, H, 73, { oxido: 0.5, claro: 1.05 })
      const m = (i, x, y, a) => { const q = mat(i, x, y, a), d = izq ? w - x : x, r = Math.exp(-d / 95) * 0.3; return { ...q, c: [q.c[0] + r * 0.75, q.c[1] + r * 0.4, q.c[2] + r * 0.14] } }
      await guardar(izq ? 'porton-izq' : 'porton-der', w, h, iluminar(w, h, H, { relieve: 9, ao, material: m, luz: [izq ? 0.5 : -0.5, -0.6, 0.62], ambiente: 0.34 }), { calidad: 76 })
    }
  },
  async suelos() {
    const w = 1500, h = 1100
    const losas = (semilla, cel) => { const r = azar(semilla); let s = ''; for (let y = 0; y < h; y += cel) for (let x = -((y / cel) % 2) * cel / 2; x < w; x += cel) { const g = 120 + r() * 70; s += `<rect x="${x + 3}" y="${y + 3}" width="${cel - 6}" height="${cel - 6}" rx="3" fill="rgb(${g},${g},${g})"/>`; if (r() < 0.16) s += `<path d="M${x + r() * cel} ${y + 4}l${r() * 30 - 15} ${cel * 0.45}l${r() * 40 - 20} ${cel * 0.45}" stroke="#333" stroke-width="3" fill="none"/>` } return s }
    const placas = () => { let s = ''; for (let y = 0; y < h; y += 183.4) for (let x = 0; x < w; x += 250) { s += `<rect x="${x + 4}" y="${y + 4}" width="242" height="175" fill="#8c8c8c"/><rect x="${x + 20}" y="${y + 20}" width="210" height="143" fill="${(Math.round(x / 250) + Math.round(y / 183)) % 3 ? '#7a7a7a' : '#525252'}"/>`; for (const [a, b] of [[12, 12], [238, 12], [12, 171], [238, 171]]) s += `<circle cx="${x + a}" cy="${y + b}" r="4.5" fill="#eee"/>`; if ((Math.round(x / 250) + Math.round(y / 183)) % 3 === 0) for (let k = 0; k < 9; k++) s += `<rect x="${x + 30 + k * 22}" y="${y + 28}" width="9" height="127" fill="#a5a5a5"/>` } return s }
    const def = [
      ['losa', losas(5, 100), 1.4, 0.3, (a, b) => [0.2 + b * 0.07 + a * 0.05, 0.19 + b * 0.065 + a * 0.045, 0.175 + b * 0.06]],
      ['placa', placas(), 1, 0.16, (a, b) => { const o = tope((a - 0.52) * 4); return [mezcla(0.17 + b * 0.06, 0.27, o), mezcla(0.18 + b * 0.06, 0.15, o), mezcla(0.195 + b * 0.06, 0.09, o)] }],
      ['lodo', '', 0, 0.9, (a, b) => [mezcla(0.13, 0.27, a) + b * 0.04, mezcla(0.125, 0.23, a) + b * 0.04, mezcla(0.1, 0.165, a) + b * 0.03]],
    ]
    for (const [nombre, dibujo, blur, k, color] of def) {
      const base = await alturas(w, h, dibujo, blur), a = ruido(w, h, 240, nombre.length * 17, 6), b = ruido(w, h, 26, 91, 4)
      const H = base.map((v, i) => v * 0.6 + (a[i] - 0.5) * k + (b[i] - 0.5) * k * 0.5), ao = await oclusion(w, h, H.map((v) => tope(v + 0.3)), 5, 1.4)
      await guardar(`suelo-${nombre}`, w, h, iluminar(w, h, H, { relieve: nombre === 'lodo' ? 9 : 5, ao, ambiente: 0.5, material: (i) => ({ c: color(a[i], b[i]), brillo: nombre === 'lodo' ? tope((0.48 - a[i]) * 3) : 0.08, metal: 0.1 }) }), { calidad: 66 })
    }
  },
}
/** Mapa de normales a partir de alturas, para que la luz del tablero 3D dibuje el relieve. */
function normales(w, h, H, fuerza, enrolla = true) {
  const out = Buffer.alloc(w * h * 3), lee = (x, y) => H[(enrolla ? (y + h) % h : tope(y, 0, h - 1)) * w + (enrolla ? (x + w) % w : tope(x, 0, w - 1))]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (lee(x - 1, y) - lee(x + 1, y)) * fuerza, ny = (lee(x, y - 1) - lee(x, y + 1)) * fuerza, n = Math.hypot(nx, ny, 1), i = (y * w + x) * 3
    out[i] = (nx / n) * 127 + 128; out[i + 1] = (-ny / n) * 127 + 128; out[i + 2] = (1 / n) * 127 + 128
  }
  return out
}
const plano = (w, h, color) => { const o = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { const c = color(i); for (let k = 0; k < 3; k++) o[i * 3 + k] = tope(c[k] * 255, 0, 255) } return o }
piezas.relieves = async () => {
  // Suelos sin luz horneada + su relieve
  const w = 1200, h = 880, r = azar(5)
  let losas = '', placas = ''
  for (let y = 0; y < h; y += 80) for (let x = -((y / 80) % 2) * 40; x < w; x += 80) { const g = 120 + r() * 80; losas += `<rect x="${x + 3}" y="${y + 3}" width="74" height="74" rx="4" fill="rgb(${g},${g},${g})"/>`; if (r() < 0.2) losas += `<path d="M${x + r() * 80} ${y + 4}l${r() * 26 - 13} 36l${r() * 34 - 17} 36" stroke="#222" stroke-width="3" fill="none"/>` }
  for (let y = 0; y < h; y += 146.7) for (let x = 0; x < w; x += 200) { const k = (Math.round(x / 200) + Math.round(y / 146)) % 3; placas += `<rect x="${x + 4}" y="${y + 4}" width="192" height="138.700" fill="#999"/><rect x="${x + 18}" y="${y + 18}" width="164" height="111" fill="${k ? '#7a7a7a' : '#3c3c3c'}"/>${[[11, 11], [189, 11], [11, 135], [189, 135]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="4.500" fill="#fff"/>`).join('')}`; if (!k) for (let q = 0; q < 8; q++) placas += `<rect x="${x + 27 + q * 20}" y="${y + 25}" width="9" height="97" fill="#b5b5b5"/>` }
  const defs = {
    losa: [losas, 1.2, 0.35, (a, b, H) => { const v = 0.24 + a * 0.16 + b * 0.08 - (H < 0.2 ? 0.14 : 0); return [v, v * 0.95, v * 0.86] }],
    placa: [placas, 0.9, 0.12, (a, b, H) => { const o = tope((a - 0.5) * 4), v = 0.22 + b * 0.1 + H * 0.1; return [mezcla(v * 0.94, 0.36, o), mezcla(v, 0.19, o), mezcla(v * 1.07, 0.1, o)] }],
    lodo: ['', 0, 1, (a, b) => [mezcla(0.13, 0.36, a) + b * 0.06, mezcla(0.12, 0.3, a) + b * 0.05, mezcla(0.095, 0.2, a) + b * 0.04]],
  }
  for (const [n, [dibujo, blur, k, color]] of Object.entries(defs)) {
    const base = await alturas(w, h, dibujo, blur), a = ruido(w, h, 200, n.length * 17, 6), b = ruido(w, h, 20, 91, 4), H = base.map((v, i) => v * 0.7 + (a[i] - 0.5) * k + (b[i] - 0.5) * (k * 0.5 + 0.08)), ao = await oclusion(w, h, H.map((v) => tope(v + 0.25)), 5, 1.1)
    await guardar(`t-${n}`, w, h, plano(w, h, (i) => color(a[i], b[i], base[i]).map((c) => c * ao[i])), { calidad: 70 })
    await guardar(`n-${n}`, w, h, normales(w, h, H, n === 'lodo' ? 9 : 5), { calidad: 72 })
  }
  // Piedra y metal repetibles para el terreno
  const s = 512, a = ruido(s, s, 128, 61, 6), b = ruido(s, s, 16, 67, 4)
  let sillares = ''
  for (let y = 0; y < s; y += 64) for (let x = -((y / 64) % 2) * 64; x < s; x += 128) { const g = 130 + azar(x * 7 + y * 13 + 999)() * 70; sillares += `<rect x="${x + 2}" y="${y + 2}" width="124" height="60" rx="5" fill="rgb(${g},${g},${g})"/>${x < 0 ? `<rect x="${x + 2 + s}" y="${y + 2}" width="124" height="60" rx="5" fill="rgb(${g},${g},${g})"/>` : ''}` }
  const p = await alturas(s, s, sillares, 1.4), Hp = p.map((v, i) => v * 0.8 + (a[i] - 0.5) * 0.3 + (b[i] - 0.5) * 0.3)
  await guardar('t-piedra', s, s, plano(s, s, (i) => { const v = 0.34 + a[i] * 0.2 + b[i] * 0.14 - (p[i] < 0.25 ? 0.2 : 0); return [v, v * 0.94, v * 0.84] }), { calidad: 70 })
  await guardar('n-piedra', s, s, normales(s, s, Hp, 4.5), { calidad: 74 })
  const Hm = a.map((v, i) => v * 0.5 + b[i] * 0.35)
  await guardar('t-metal', s, s, plano(s, s, (i) => { const o = tope((a[i] - 0.52) * 5), v = 0.34 + b[i] * 0.16; return [mezcla(v * 0.96, 0.4, o), mezcla(v, 0.2, o), mezcla(v * 1.05, 0.1, o)] }), { calidad: 70 })
  await guardar('n-metal', s, s, normales(s, s, Hm, 4), { calidad: 72 })
}
const pedidas = process.argv.slice(2)
await Promise.all(Object.entries(piezas).filter(([n]) => !pedidas.length || pedidas.includes(n)).map(([, f]) => f()))
