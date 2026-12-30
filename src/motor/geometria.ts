/** Geometría en pulgadas sobre un tablero visto desde arriba. */
export interface Punto { x: number; y: number }
export interface Pieza { id: string; tipo: string; x: number; y: number; an: number; al: number; g: number }
export interface ClaseTerreno { nombre: string; clase: string; tapa: boolean; aventajado: boolean; alto: number }
export interface Disco extends Punto { r: number }

export const ANCHO = 30
export const ALTO = 22
export const radioPeana = (mm: number) => mm / 25.4 / 2
export const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y)
/** Distancia entre bordes de peana. */
export const separacion = (a: Disco, b: Disco) => Math.max(0, distancia(a, b) - a.r - b.r)

export function esquinas(p: Pieza): Punto[] {
  const g = (p.g * Math.PI) / 180, c = Math.cos(g), s = Math.sin(g)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const dx = (i * p.an) / 2, dy = (j * p.al) / 2
    return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c }
  })
}

const cruz = (o: Punto, a: Punto, b: Punto) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
function seCortan(a: Punto, b: Punto, c: Punto, d: Punto) {
  const p = cruz(a, b, c), q = cruz(a, b, d), r = cruz(c, d, a), s = cruz(c, d, b)
  return p * q < 0 && r * s < 0
}
export function dentro(p: Punto, z: Pieza) {
  const g = (-z.g * Math.PI) / 180, dx = p.x - z.x, dy = p.y - z.y
  const x = dx * Math.cos(g) - dy * Math.sin(g), y = dx * Math.sin(g) + dy * Math.cos(g)
  return Math.abs(x) <= z.an / 2 && Math.abs(y) <= z.al / 2
}
export function cruzaPieza(a: Punto, b: Punto, z: Pieza) {
  const e = esquinas(z)
  return dentro(a, z) || dentro(b, z) || e.some((p, i) => seCortan(a, b, p, e[(i + 1) % 4]))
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
  const cuentan = piezas.filter((z) => z !== pisoDe && z !== pisoA && clases[z.tipo] && clases[z.tipo].clase !== 'expuesto')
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
