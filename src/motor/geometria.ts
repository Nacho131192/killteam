/** Geometría en pulgadas sobre un tablero visto desde arriba. */
export interface Punto { x: number; y: number }
export interface Pieza { id: string; tipo: string; x: number; y: number; an: number; al: number; g: number }
export interface ClaseTerreno { nombre: string; clase: string; tapa: boolean; aventajado: boolean; alto: number }
export interface Disco extends Punto { r: number }

export const ANCHO = 30
export const ALTO = 22
export const radioPeana = (mm: number) => mm / 25.4 / 2
export const distancia = (a: Punto, b: Punto) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y) }
/** Distancia entre bordes de peana. */
export const separacion = (a: Disco, b: Disco) => Math.max(0, distancia(a, b) - a.r - b.r)

/** Lo que no cambia de una pieza mientras no se mueva. La IA lo pide millones de veces por batalla. */
interface Hecha { x: number; y: number; an: number; al: number; g: number; c: number; s: number; r: number; e: Punto[] }
const hechas = new WeakMap<Pieza, Hecha>()
function hecha(p: Pieza): Hecha {
  const h = hechas.get(p)
  if (h && h.x === p.x && h.y === p.y && h.an === p.an && h.al === p.al && h.g === p.g) return h
  const g = (p.g * Math.PI) / 180, c = Math.cos(g), s = Math.sin(g)
  const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const dx = (i * p.an) / 2, dy = (j * p.al) / 2
    return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c }
  })
  const n = { x: p.x, y: p.y, an: p.an, al: p.al, g: p.g, c, s, r: Math.sqrt(p.an * p.an + p.al * p.al) / 2 + 1e-6, e }
  hechas.set(p, n)
  return n
}
export const esquinas = (p: Pieza): Punto[] => hecha(p).e
/** Descarte rápido: el tramo pasa más lejos del centro que la esquina más alejada, con `margen` de más. */
function lejos(a: Punto, b: Punto, h: Hecha, margen = 0) {
  const x = b.x - a.x, y = b.y - a.y, l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((h.x - a.x) * x + (h.y - a.y) * y) / l)) : 0, u = a.x + t * x - h.x, v = a.y + t * y - h.y, m = h.r + margen
  return u * u + v * v > m * m
}

const cruz = (o: Punto, a: Punto, b: Punto) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
function seCortan(a: Punto, b: Punto, c: Punto, d: Punto) {
  const p = cruz(a, b, c), q = cruz(a, b, d), r = cruz(c, d, a), s = cruz(c, d, b)
  return p * q < 0 && r * s < 0
}
export function dentro(p: Punto, z: Pieza) {
  const h = hecha(z), dx = p.x - z.x, dy = p.y - z.y
  const x = dx * h.c + dy * h.s, y = dy * h.c - dx * h.s
  return Math.abs(x) <= z.an / 2 && Math.abs(y) <= z.al / 2
}
export function cruzaPieza(a: Punto, b: Punto, z: Pieza) {
  const h = hecha(z), e = h.e
  if (lejos(a, b, h)) return false
  return dentro(a, z) || dentro(b, z) || seCortan(a, b, e[0], e[1]) || seCortan(a, b, e[1], e[2]) || seCortan(a, b, e[2], e[3]) || seCortan(a, b, e[3], e[0])
}
function aSegmento(p: Punto, a: Punto, b: Punto) {
  const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l)) : 0
  return distancia(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
}
export function distanciaPieza(p: Punto, z: Pieza) {
  if (dentro(p, z)) return 0
  const e = esquinas(z)
  return Math.min(...e.map((q, i) => aSegmento(p, q, e[(i + 1) % 4])))
}

/** Centro y borde de una peana, con el muestreo orientado para incluir siempre los puntos tangentes. */
const muestra = (d: Disco, n = 12, giro = 0): Punto[] => [
  { x: d.x, y: d.y },
  ...Array.from({ length: n }, (_, i) => {
    const a = giro + (i / n) * Math.PI * 2
    return { x: d.x + Math.cos(a) * d.r * 0.96, y: d.y + Math.sin(a) * d.r * 0.96 }
  }),
]

export interface Vision {
  distancia: number
  visible: boolean
  cubierto: boolean
  ofuscado: boolean
  /** Pulgadas de altura estimadas a favor del tirador (0 o 3) */
  altura: number
  motivos: string[]
}

/**
 * Lectura orientativa de la línea de visión. El plano es cenital, así que la mesa física manda:
 * la interfaz deja corregir cada dato antes de tirar.
 */
export function evaluarVision(de: Disco, a: Disco, piezas: Pieza[], clases: Record<string, ClaseTerreno>, humos: Punto[] = [], moscas: Punto[] = []): Vision {
  const dist = separacion(de, a)
  const motivos: string[] = []
  const sobre = (d: Disco) => piezas.find((z) => clases[z.tipo]?.aventajado && dentro(d, z))
  const pisoDe = sobre(de), pisoA = sobre(a)
  const altura = pisoDe && !pisoA ? 3 : 0
  // Ninguna línea entre las dos peanas se aparta de la que une sus centros más que la peana mayor.
  const ancho = Math.max(de.r, a.r)
  const cuentan = piezas.filter((z) => z !== pisoDe && z !== pisoA && clases[z.tipo] && clases[z.tipo].clase !== 'expuesto' && !lejos(de, a, hecha(z), ancho))
  const hacia = Math.atan2(de.y - a.y, de.x - a.x), destinos = muestra(a, 12, hacia)
  const visible = destinos.some((q) => !cuentan.some((z) => clases[z.tipo].tapa && cruzaPieza(de, q, z)))
  if (!visible) motivos.push('Un muro tapa toda la línea')
  let cubierto = false, ofuscado = false
  const origenes = muestra(de, 8, hacia)
  // Solo cuenta el terreno que la línea cruza antes de llegar a la peana: se mira la mitad que da al tirador, no la trasera.
  const cara = destinos.slice(1).filter((q) => (q.x - a.x) * (de.x - a.x) + (q.y - a.y) * (de.y - a.y) >= -1e-9)
  for (const z of cuentan) {
    if (!origenes.some((o) => cara.some((q) => cruzaPieza(o, q, z)))) continue
    const c = clases[z.tipo]
    const cerca = Math.max(0, distanciaPieza(a, z) - a.r)
    const mia = Math.max(0, distanciaPieza(de, z) - de.r)
    if (cerca <= 1 && dist > 2) { cubierto = true; motivos.push(`${c.nombre} a ${cerca.toFixed(1)}" del blanco: a cubierto`) }
    else if (c.clase === 'pesado' && cerca > 1 && mia > 1) { ofuscado = true; motivos.push(`${c.nombre} interpuesto: ofuscado`) }
  }
  // Desde arriba, una plataforma con el blanco encima cubre a quien está en ella.
  if (pisoA && !pisoDe && dist > 2) { cubierto = true; motivos.push('El blanco está en alto, tras el borde') }
  for (const h of humos) {
    const enHumo = (d: Disco) => distancia(d, h) + d.r <= 1 + 1e-6
    if ((enHumo(a) || enHumo(de)) && dist > 2) { ofuscado = true; motivos.push('Humo: ofuscado') }
  }
  // Nube de moscas: solo protege al blanco, y desde más de 3".
  if (dist > 3 && moscas.some((h) => distancia(a, h) + a.r <= 1 + 1e-6)) { ofuscado = true; motivos.push('Nube de moscas: ofuscado') }
  return { distancia: dist, visible, cubierto, ofuscado, altura, motivos }
}

/** Zona de control: a 1" o menos y a la vista. Un muro o un pilar entre los dos la corta. */
export const enControl = (a: Disco, b: Disco, piezas: Pieza[], clases: Record<string, ClaseTerreno>) => separacion(a, b) <= 1 && !tapadas(a, b, piezas, clases)
const tapadas = (a: Disco, b: Disco, piezas: Pieza[], clases: Record<string, ClaseTerreno>) => { const xs = piezas.filter((z) => clases[z.tipo]?.tapa && distanciaPieza(b, z) - b.r <= 1); return xs.length > 0 && muestra(b, 8, Math.atan2(a.y - b.y, a.x - b.x)).every((q) => xs.some((z) => cruzaPieza(a, q, z))) }
/** Cada tramo recto se redondea hacia arriba a pulgada entera. */
export const costeRuta = (ruta: Punto[]) => ruta.slice(1).reduce((s, p, i) => s + Math.ceil(distancia(ruta[i], p) - 0.02), 0)
export const enTablero = (d: Disco) => d.x - d.r >= 0 && d.y - d.r >= 0 && d.x + d.r <= ANCHO && d.y + d.r <= ALTO
/** El jugador 0 despliega a la izquierda y el 1 a la derecha. */
export const enDescenso = (d: Disco, lado: 0 | 1, fondo = 3) => (lado === 0 ? d.x + d.r <= fondo + 0.01 : d.x - d.r >= ANCHO - fondo - 0.01)
export const enTerritorio = (d: Disco, lado: 0 | 1) => (lado === 0 ? d.x + d.r <= ANCHO / 2 : d.x - d.r >= ANCHO / 2)

/** Punto en que un segmento toca una pieza por primera vez (0..1), o null si no la cruza. */
export function primerCorte(a: Punto, b: Punto, z: Pieza): number | null {
  if (dentro(a, z)) return 0
  const e = esquinas(z), d = { x: b.x - a.x, y: b.y - a.y }
  let t: number | null = null
  e.forEach((p, i) => {
    const q = e[(i + 1) % 4], s = { x: q.x - p.x, y: q.y - p.y }, k = d.x * s.y - d.y * s.x
    if (Math.abs(k) < 1e-9) return
    const u = ((p.x - a.x) * s.y - (p.y - a.y) * s.x) / k, v = ((p.x - a.x) * d.y - (p.y - a.y) * d.x) / k
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && (t === null || u < t)) t = u
  })
  return t
}

/** Distancia de un punto a un segmento. */
export const aTramo = (q: Punto, a: Punto, b: Punto) => { const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = l ? Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / l)) : 0; return Math.hypot(q.x - a.x - t * (b.x - a.x), q.y - a.y - t * (b.y - a.y)) }
