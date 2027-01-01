import * as T from 'three'
import { distanciaPieza, type Pieza } from '../motor/geometria'
import type { Materiales } from './materiales3d'
import { azarDe, cascote, en, Taller } from './taller3d'

/** Altura visual de cada tipo: algo menor que la de juego para no tapar las fichas. */
export const ALTURA: Record<string, number> = { muro: 2.5, pilar: 3, contenedor: 1.25, plataforma: 1.3, ruina: 0.75, barricada: 0.7, 'barricada-pesada': 1, alambre: 0.45 }

/** Contorno de arco apuntado, de la base izquierda a la derecha pasando por la clave. */
export function ojiva(an: number, recta: number, y0 = 0, seg = 7): T.Vector2[] {
  const m = an / 2, xs: T.Vector2[] = [new T.Vector2(-m, y0)]
  // Dos arcos con centro en la imposta contraria: el arco gótico de libro.
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * (Math.PI / 3); xs.push(new T.Vector2(m - Math.cos(a) * an, y0 + recta + Math.sin(a) * an)) }
  for (let i = seg - 1; i >= 0; i--) { const a = (i / seg) * (Math.PI / 3); xs.push(new T.Vector2(Math.cos(a) * an - m, y0 + recta + Math.sin(a) * an)) }
  xs.push(new T.Vector2(m, y0))
  return xs
}
const extruye = (s: T.Shape, an: number, b = 0.025) => new T.ExtrudeGeometry(s, { depth: Math.max(0.01, an - b * 2), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -an / 2 + b)
/** Moldura que sigue un arco apuntado */
const moldura = (an: number, recta: number, ancho: number, fondo: number) => { const s = new T.Shape(ojiva(an + ancho * 2, recta)); s.holes.push(new T.Path(ojiva(an, recta, -0.001).reverse())); return extruye(s, fondo, 0.018) }

export function construirPieza(z: Pieza, m: Materiales, detalle: 0 | 1 | 2 = 2): T.Group {
  const g = new T.Group(), t = new Taller(), r = azarDe(z.id + z.tipo + z.an + z.al), L = Math.max(z.an, z.al), G0 = Math.min(z.an, z.al), h = ALTURA[z.tipo] ?? 1
  const fino = detalle > 1, medio = detalle > 0
  // Las piezas alargadas se modelan a lo largo de X y se giran si su lado largo es el otro.
  if (z.al > z.an && ['muro', 'ruina', 'barricada', 'barricada-pesada', 'alambre', 'contenedor'].includes(z.tipo)) t.base.makeRotationY(Math.PI / 2)
  const escombros = (n: number, ancho: number, fondo: number, tam = 0.13) => { for (let i = 0; i < n; i++) { const k = tam * (0.35 + r() * r() * 1.3); t.mas(r() < 0.82 ? 'piedra' : 'oscuro', cascote(r, k), en((r() - 0.5) * ancho, k * 0.35, (r() < 0.5 ? -1 : 1) * (fondo / 2 + r() * 0.24), r() * 3, r() * 6, r() * 3)) } }
  /** Paño de sillería con la coronación rota y, si cabe, un ventanal */
  const pano = (an: number, alto: number, fondo: number, rotura: number, hueco?: { an: number; recta: number; y: number }) => {
    const s = new T.Shape(), n = Math.max(3, Math.round(an * 4)); s.moveTo(-an / 2, 0); s.lineTo(an / 2, 0)
    let y = alto * (1 - r() * rotura)
    for (let i = 0; i <= n; i++) { const x = an / 2 - (i / n) * an; s.lineTo(x, y); if (i < n && r() < 0.62) { y = alto * (1 - r() * rotura); s.lineTo(x - (an / n) * 0.15, y) } }
    s.closePath()
    if (hueco) s.holes.push(new T.Path(ojiva(hueco.an, hueco.recta, hueco.y).reverse()))
    return extruye(s, fondo, 0.03)
  }
  /** Armadura oxidada que asoma por la rotura */
  const ferralla = (x: number, y: number, zz: number) => t.tubo('oxido', [[x, y - 0.15, zz], [x + (r() - 0.5) * 0.06, y + 0.12, zz], [x + (r() - 0.5) * 0.3, y + 0.2 + r() * 0.16, zz + (r() - 0.5) * 0.3]], 0.016, 5, 7, 0.5)
  /** Farol de pared: jaula de latón con luz dentro */
  const farol = (x: number, y: number, zz: number, s: number) => { t.caja('oscuro', 0.07, 0.07, 0.13, en(x, y + 0.13, zz + s * 0.05)).caja('lumen', 0.055, 0.12, 0.055, en(x, y, zz + s * 0.11), 0.012); if (medio) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.caja('laton', 0.014, 0.17, 0.014, en(x + a * 0.04, y, zz + s * 0.11 + b * 0.04), 0.003); t.mas('laton', new T.ConeGeometry(0.075, 0.07, 4), en(x, y + 0.115, zz + s * 0.11, 0, Math.PI / 4)).mas('laton', new T.CylinderGeometry(0.05, 0.02, 0.04, 4), en(x, y - 0.09, zz + s * 0.11, 0, Math.PI / 4)) }

  switch (z.tipo) {
    case 'muro': {
      // El alma maciza tapa la vista, como dicen sus reglas; los ventanales solo se hunden en ella.
      // La huella de la regla es F: contrafuertes, cornisas y tuberías quedan dentro. Los estribos de los extremos la llenan
      // entera, así que toda línea que la cruza choca con piedra y ninguna que pase por fuera la roza.
      const F = G0, G = Math.max(0.18, G0 - 0.4), n = Math.max(1, Math.round(L / 1.5)), paso = L / n, an = paso * 0.46
      t.caja('piedra', L, 0.3, G + 0.14, en(0, 0.15), 0.06).caja('piedra', L - 0.04, 0.12, G + 0.05, en(0, 0.35), 0.045)
      t.caja('piedra', L - 0.1, h * 0.76, G * 0.34, en(0, h * 0.38 + 0.1), 0.03, 0.5)
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + (i + 0.5) * paso, alto = h - 0.4 - (r() < 0.34 ? 0.35 + r() * 0.2 : 0), recta = Math.min(0.72, alto - an - 0.55)
        t.mas('piedra', pano(paso - 0.08, alto, G * 0.86, 0.2, { an, recta, y: 0.16 }), en(x, 0.38))
        t.mas('talla', moldura(an, recta, 0.055, G * 0.86 + 0.09), en(x, 0.54))
        t.caja('talla', an + 0.22, 0.075, G + 0.06, en(x, 0.52), 0.025)
        if (medio) for (const s of [-1, 1]) {
          const q = s * G * 0.27
          // Tracería: parteluz, dos lancetas y un rosetón.
          t.caja('talla', 0.04, recta + an * 0.34, 0.05, en(x, 0.54 + (recta + an * 0.34) / 2, q), 0.01)
          for (const l of [-1, 1]) t.mas('talla', moldura(an * 0.36, recta - 0.02, 0.022, 0.05), en(x + l * an * 0.25, 0.54, q))
          t.mas('talla', new T.TorusGeometry(an * 0.17, 0.02, 5, 14), en(x, 0.54 + recta + an * 0.42, q))
          if (fino) for (let k = 0; k < 4; k++) t.mas('talla', new T.TorusGeometry(an * 0.065, 0.012, 4, 8), en(x + Math.cos(k * 1.571) * an * 0.085, 0.54 + recta + an * 0.42 + Math.sin(k * 1.571) * an * 0.085, q))
          // Reja o rescoldo tras el ventanal, según el paño.
          if ((i + (s > 0 ? 1 : 0)) % 3 === 0) t.caja('lumen', an * 0.8, 0.03, 0.02, en(x, 0.62, s * G * 0.185), 0.004).caja('lumen', 0.025, recta * 0.6, 0.02, en(x + an * 0.25, 0.68 + recta * 0.3, s * G * 0.185), 0.004)
          else if (fino) for (let k = 0; k < 4; k++) t.caja('oscuro', an * 0.94, 0.022, 0.022, en(x, 0.72 + k * recta * 0.26, s * G * 0.22), 0.004)
        }
        if (alto > h - 0.5) { t.caja('talla', paso - 0.3, 0.085, G + 0.1, en(x, h - 0.32), 0.03); if (fino) for (let k = 0; k < 7; k++) for (const s of [-1, 1]) t.caja('talla', 0.06, 0.07, 0.07, en(x + (k - 3) * (paso - 0.42) / 6.6, h - 0.4, s * (G / 2 + 0.005)), 0.012) } else if (fino) { ferralla(x - 0.2, alto + 0.32, 0.03); ferralla(x + 0.12, alto + 0.3, -0.04) }
      }
      for (const s of [-1, 1]) { t.caja('piedra', 0.24, h - 0.34, F, en(s * (L / 2 - 0.12), (h - 0.34) / 2), 0.035).caja('talla', 0.26, 0.1, F, en(s * (L / 2 - 0.13), h - 0.32), 0.03); if (medio) for (const y of [0.55, 1.25]) t.caja('talla', 0.26, 0.07, F, en(s * (L / 2 - 0.13), y), 0.025); if (fino) for (const q of [-1, 1]) t.pernos('laton', [s * (L / 2 - 0.12), 0.3, q * (F / 2 - 0.004)], [s * (L / 2 - 0.12), h - 0.55, q * (F / 2 - 0.004)], 5, 0.022, [q * Math.PI / 2, 0, 0]) }
      for (let i = 0; i <= n; i++) {
        const x = Math.max(-L / 2 + 0.13, Math.min(L / 2 - 0.13, -L / 2 + i * paso)), roto = r() < 0.28, y1 = roto ? 1.5 : 1.85
        t.caja('piedra', 0.27, 1.05, G + 0.34, en(x, 0.525), 0.04).caja('talla', 0.3, 0.08, G + 0.4, en(x, 1.07), 0.03).caja('piedra', 0.22, y1 - 1, G + 0.2, en(x, 1.05 + (y1 - 1) / 2), 0.035)
        for (const s of [-1, 1]) t.caja('talla', 0.23, 0.05, 0.2, en(x, 1.16, s * (G / 2 + 0.11), s * 0.75), 0.015)
        if (!roto) { t.caja('talla', 0.27, 0.07, G + 0.26, en(x, y1 + 0.05), 0.025).caja('piedra', 0.2, 0.42, G * 0.8, en(x, y1 + 0.28), 0.03).mas('talla', new T.ConeGeometry(0.15, 0.42, 4), en(x, y1 + 0.68, 0, 0, Math.PI / 4)); if (medio) t.mas('laton', new T.OctahedronGeometry(0.045), en(x, y1 + 0.92)); if (fino) for (const s of [-1, 1]) t.mas('talla', moldura(0.09, 0.2, 0.02, 0.03), en(x, 0.35, s * (G / 2 + 0.175))) } else if (fino) ferralla(x, y1 + 0.05, 0)
        if (i % 2 === 1 || n < 3) farol(x, 1.42, (G / 2 + 0.03) * (i % 4 === 1 ? 1 : -1), i % 4 === 1 ? 1 : -1)
      }
      if (medio) {
        // Conducciones: una bajante y un colector bajo la cornisa, con abrazaderas.
        const s = r() < 0.5 ? 1 : -1, q = s * (G / 2 + 0.075), x0 = -L / 2 + 0.34
        t.tubo('oxido', [[x0, 0.02, q], [x0, 0.6, q], [x0, h - 0.62, q], [x0 + 0.14, h - 0.5, q], [L / 2 - 0.5, h - 0.5, q]], 0.048, 8, 26, 0.02).tubo('oscuro', [[x0 + 0.13, 0.02, q], [x0 + 0.13, 0.8, q], [x0 + 0.13, h - 0.78, q], [x0 + 0.25, h - 0.64, q], [L / 2 - 0.9, h - 0.64, q]], 0.03, 6, 24, 0.02)
        for (let k = 0; k < 3; k++) t.caja('laton', 0.24, 0.035, 0.12, en(x0 + 0.06, 0.4 + k * 0.6, q), 0.008)
      }
      if (medio && L > 3) {
        // Consola empotrada en un vano: pantalla tenue, esferas y mandos.
        const s = r() < 0.5 ? 1 : -1, x = -L / 2 + (Math.floor(n / 2) + 0.5) * paso, q = s * (G / 2 + 0.06)
        t.caja('oscuro', 0.62, 0.74, 0.1, en(x, 0.82, q), 0.02).caja('metal', 0.68, 0.05, 0.14, en(x, 1.21, q), 0.015).caja('metal', 0.6, 0.04, 0.16, en(x, 0.62, q + s * 0.02, s * 0.4), 0.012).caja('frio', 0.26, 0.17, 0.012, en(x - 0.13, 1.03, q + s * 0.052), 0.003)
        for (let k = 0; k < 2; k++) t.mas('laton', new T.TorusGeometry(0.058, 0.013, 6, 16), en(x + 0.11 + k * 0.13, 1.03, q + s * 0.052)).mas('saco', new T.CylinderGeometry(0.05, 0.05, 0.01, 14), en(x + 0.11 + k * 0.13, 1.03, q + s * 0.05, Math.PI / 2))
        if (fino) { for (let k = 0; k < 7; k++) t.mas(k % 3 ? 'laton' : 'brasa', new T.CylinderGeometry(0.014, 0.014, 0.03, 6), en(x - 0.22 + k * 0.073, 0.655, q + s * 0.07, s * 0.4)); for (let k = 0; k < 5; k++) t.caja('goma', 0.46, 0.014, 0.02, en(x, 0.5 + k * 0.022, q + s * 0.045), 0.002); t.tubo('goma', [[x + 0.3, 0.6, q], [x + 0.42, 0.34, q], [x + 0.5, 0.06, q - s * 0.02]], 0.018, 6, 10, 0.5) }
        // Válvula sobre el colector.
        const v = L / 2 - 0.85, w = s * (G / 2 + 0.13); t.mas('oxido', new T.TorusGeometry(0.1, 0.016, 6, 18), en(v, h - 0.5, w)).mas('laton', new T.CylinderGeometry(0.022, 0.022, 0.07, 8), en(v, h - 0.5, w - s * 0.02, Math.PI / 2)); for (let k = 0; k < 3; k++) t.caja('oxido', 0.19, 0.016, 0.016, en(v, h - 0.5, w, 0, 0, k * 1.047), 0.003)
      }
      if (fino) for (let k = 0; k < 3; k++) { const x = -L / 2 + 0.5 + r() * (L - 1), s = r() < 0.5 ? 1 : -1; t.caja('saco', 0.13, 0.26, 0.006, en(x, 1.0 + r() * 0.3, s * (G * 0.43 + 0.006), 0, 0, (r() - 0.5) * 0.14), 0.002).mas('pintura', new T.CylinderGeometry(0.03, 0.034, 0.014, 10), en(x, 1.14, s * (G * 0.43 + 0.014), Math.PI / 2)) }
      escombros(fino ? 22 : medio ? 9 : 3, L * 0.95, F - 0.1)
      break
    }
    case 'pilar': {
      const oct = (r1: number, r2: number, alto: number, y: number, mat: 'piedra' | 'talla' = 'piedra', o = 1) => t.mas(mat, new T.CylinderGeometry(r1, r2, alto, 8).toNonIndexed(), en(0, y, 0, 0, Math.PI / 8), o)
      // Machón compuesto: el fuste octogonal y cuatro columnas de esquina llenan la planta cuadrada de la regla.
      const k = (Math.min(z.an, z.al) / 2) * 0.79, K = Math.min(z.an, z.al) / 2, e = Math.min(0.36, K * 0.46)
      t.base.makeScale(z.an / (2 * K), 1, z.al / (2 * K))
      t.caja('piedra', K * 2, 0.16, K * 2, en(0, 0.08), 0.045).caja('talla', K * 1.96, 0.07, K * 1.96, en(0, 0.19), 0.03).caja('piedra', K * 2, 0.16, K * 2, en(0, h - 0.1), 0.045).caja('talla', K * 1.94, 0.08, K * 1.94, en(0, h - 0.23), 0.03)
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = a * (K - e / 2), zz = b * (K - e / 2)
        t.caja('piedra', e, h - 0.1, e, en(x, (h - 0.1) / 2, zz), 0.05); if (medio) for (const y of [0.34, h * 0.5, h - 0.4]) t.caja('talla', e + 0.005, 0.09, e + 0.005, en(x, y, zz), 0.03)
        if (fino) { t.pernos('laton', [x, 0.5, zz + b * (e / 2 - 0.004)], [x, h - 0.6, zz + b * (e / 2 - 0.004)], 6, 0.02, [b * Math.PI / 2, 0, 0]); t.mas('talla', moldura(e * 0.5, 0.5, 0.02, 0.02), en(x + a * (e / 2 - 0.012), 0.6, zz, 0, Math.PI / 2)) }
      }
      oct(K * 0.9, K * 0.9, h - 0.4, h / 2, 'piedra', 0.8)
      oct(k * 1.2, k * 1.26, 0.2, 0.1); oct(k * 1.06, k * 1.18, 0.12, 0.26, 'talla'); oct(k * 0.94, k * 1.02, 0.12, 0.38)
      oct(k * 0.6, k * 0.64, h - 0.9, h / 2, 'piedra', 0.75)
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, x = Math.cos(a) * k * 0.66, zz = Math.sin(a) * k * 0.66, gordo = i % 2 === 0; t.mas('talla', new T.CylinderGeometry(gordo ? 0.12 : 0.07, gordo ? 0.13 : 0.075, h - 0.95, gordo ? 10 : 7), en(x, h / 2, zz)); if (medio && gordo) for (const y of [0.52, 1.5, h - 0.52]) t.mas('talla', new T.TorusGeometry(0.135, 0.028, 5, 12), en(x, y, zz, Math.PI / 2)) }
      for (const y of [1.12, 1.95]) { t.mas('oscuro', new T.CylinderGeometry(k * 0.86, k * 0.86, 0.13, 8, 1, true), en(0, y, 0, 0, Math.PI / 8)); for (let i = 0; medio && i < 8; i++) { const a = (i * Math.PI) / 4; t.mas('laton', new T.SphereGeometry(0.035, 6, 4), en(Math.cos(a) * k * 0.82, y, Math.sin(a) * k * 0.82)) } }
      oct(k * 0.98, k * 0.7, 0.24, h - 0.36, 'talla'); oct(k * 1.12, k * 1.0, 0.13, h - 0.18); oct(k * 0.92, k * 1.06, 0.08, h - 0.08, 'talla')
      if (medio) for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; t.caja('talla', 0.12, 0.2, 0.14, en(Math.cos(a) * k * 0.92, h - 0.36, Math.sin(a) * k * 0.92, 0, -a), 0.03) }
      // Arranque roto del nervio que sostenía.
      for (let i = 0; i < (medio ? 4 : 2); i++) { const a = (i * Math.PI) / 2 + 0.785, l = 0.12 + r() * 0.34; t.caja('piedra', 0.4, l, 0.2, en(Math.cos(a) * k * 0.62, h + l / 2 - 0.05, Math.sin(a) * k * 0.62, 0, -a, 0.3), 0.06).mas('piedra', cascote(r, 0.13), en(Math.cos(a) * k * 0.4, h + 0.06, Math.sin(a) * k * 0.4, r() * 3, r() * 3)) }
      if (fino) { ferralla(0.05, h + 0.1, 0.02); ferralla(-0.1, h + 0.1, -0.06); for (let i = 0; i < 9; i++) { const a = r() * 6.28, q = K * (0.72 + r() * 0.22), y = 0.06 + r() * 0.12; t.mas('saco', new T.CylinderGeometry(0.03, 0.036, y, 7), en(Math.cos(a) * q, 0.2 + y / 2, Math.sin(a) * q)); t.mas('lumen', new T.ConeGeometry(0.012, 0.05, 5), en(Math.cos(a) * q, 0.23 + y, Math.sin(a) * q)) } }
      farol(0, 1.5, K - 0.18, 1); if (medio) farol(0, 1.5, -K + 0.18, -1)
      escombros(fino ? 16 : 5, K * 1.9, K * 1.8, 0.12)
      break
    }
    case 'plataforma': {
      const A = z.an, B = z.al, y = h
      // Tablero: marco de viga, chapa hundida y parrilla de verdad encima.
      t.caja('oscuro', A - 0.1, 0.05, B - 0.1, en(0, y - 0.1), 0.01, 0.55)
      for (const s of [-1, 1]) { t.caja('metal', A, 0.2, 0.13, en(0, y - 0.09, s * (B / 2 - 0.065)), 0.025).caja('metal', 0.13, 0.2, B - 0.26, en(s * (A / 2 - 0.065), y - 0.09), 0.025); if (medio) { t.pernos('laton', [-A / 2 + 0.15, y - 0.08, s * (B / 2)], [A / 2 - 0.15, y - 0.08, s * (B / 2)], Math.round(A * 2.2), 0.026, [s * Math.PI / 2, 0, 0]); t.pernos('laton', [s * A / 2, y - 0.08, -B / 2 + 0.15], [s * A / 2, y - 0.08, B / 2 - 0.15], Math.round(B * 2.2), 0.026, [0, 0, -s * Math.PI / 2]) } }
      const nx = fino ? Math.round(A / 0.15) : medio ? Math.round(A / 0.3) : Math.round(A / 0.7), nz = Math.max(2, Math.round(B / 0.95))
      for (let i = 1; i < nx; i++) t.caja('metal', 0.035, 0.055, B - 0.26, en(-A / 2 + (i * A) / nx, y - 0.045), 0.008)
      for (let i = 1; i < nz; i++) t.caja('oscuro', A - 0.24, 0.07, 0.08, en(0, y - 0.045, -B / 2 + (i * B) / nz), 0.015)
      // Placas de paso remachadas sobre la parrilla.
      if (medio) for (const [x, q] of [[-A * 0.24, B * 0.22], [A * 0.27, -B * 0.25]]) { t.caja('oxido', A * 0.3, 0.025, B * 0.3, en(x, y - 0.008, q), 0.01); for (const a of [-1, 1]) for (const b of [-1, 1]) t.mas('laton', new T.SphereGeometry(0.03, 6, 3), en(x + a * A * 0.13, y + 0.004, q + b * B * 0.13)) }
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = a * (A / 2 - 0.17), q = b * (B / 2 - 0.17)
        // Pies en perfil de doble T con zapata y cartela.
        t.caja('oscuro', 0.22, 0.045, 0.22, en(x, 0.022, q)).caja('metal', 0.19, h - 0.2, 0.04, en(x, (h - 0.2) / 2, q - 0.075), 0.012).caja('metal', 0.19, h - 0.2, 0.04, en(x, (h - 0.2) / 2, q + 0.075), 0.012).caja('oscuro', 0.05, h - 0.2, 0.13, en(x, (h - 0.2) / 2, q), 0.01)
        if (medio) { t.caja('metal', 0.05, 0.46, 0.05, en(x - a * 0.17, h - 0.36, q, 0, 0, a * -0.8), 0.012).caja('metal', 0.05, 0.46, 0.05, en(x, h - 0.36, q - b * 0.17, b * 0.8), 0.012); t.pernos('laton', [x - 0.08, 0.05, q - 0.08], [x + 0.08, 0.05, q + 0.08], 2, 0.022) }
        // Barandilla: montante con remate y dos largueros.
        t.caja('oscuro', 0.06, 0.52, 0.06, en(a * (A / 2 - 0.06), h + 0.26, b * (B / 2 - 0.06)), 0.012).mas('laton', new T.SphereGeometry(0.05, 8, 6), en(a * (A / 2 - 0.06), h + 0.55, b * (B / 2 - 0.06)))
      }
      for (const s of [-1, 1]) for (const yy of [0.27, 0.48]) {
        // Los lados largos quedan abiertos en el centro para la escalera y el paso.
        const l = A * 0.29; for (const a of [-1, 1]) t.tubo('metal', [[a * (A / 2 - 0.06), h + yy, s * (B / 2 - 0.06)], [a * (A / 2 - 0.06 - l), h + yy, s * (B / 2 - 0.06)]], 0.024, 6, 1)
        t.tubo('metal', [[s * (A / 2 - 0.06), h + yy, -B / 2 + 0.06], [s * (A / 2 - 0.06), h + yy, B / 2 - 0.06]], 0.024, 6, 1)
      }
      for (const s of [-1, 1]) for (const a of [-1, 1]) t.caja('oscuro', 0.045, 0.5, 0.045, en(a * (A / 2 - 0.06 - A * 0.29), h + 0.25, s * (B / 2 - 0.06)), 0.01)
      if (medio) {
        for (const s of [-1, 1]) { const q = s * (B / 2 - 0.17), a = Math.atan2(h - 0.45, A - 0.5), l = Math.hypot(h - 0.45, A - 0.5); if (s > 0) t.caja('oxido', l, 0.045, 0.045, en(0, h / 2, q, 0, 0, a), 0.01).caja('oxido', l, 0.045, 0.045, en(0, h / 2, q, 0, 0, -a), 0.01).mas('laton', new T.CylinderGeometry(0.08, 0.08, 0.08, 8), en(0, h / 2, q, Math.PI / 2)) }
        // Escalera de mano en un lado largo.
        for (const a of [-1, 1]) t.caja('metal', 0.045, h + 0.32, 0.045, en(a * 0.2, (h + 0.32) / 2, -B / 2 + 0.03), 0.01)
        for (let i = 0; i < 7; i++) t.tubo('metal', [[-0.2, 0.14 + i * 0.19, -B / 2 + 0.03], [0.2, 0.14 + i * 0.19, -B / 2 + 0.03]], 0.018, 5, 1)
        // Depósito y mangueras bajo el tablero.
        t.mas('pintura', new T.CapsuleGeometry(0.3, B * 0.34, 5, 14), en(A * 0.2, 0.36, 0, Math.PI / 2)); for (const q of [-1, 1]) t.mas('oscuro', new T.TorusGeometry(0.31, 0.03, 5, 18), en(A * 0.2, 0.36, q * B * 0.12)); t.caja('oscuro', 0.5, 0.1, B * 0.4, en(A * 0.2, 0.05), 0.02)
        t.tubo('goma', [[A * 0.2, 0.62, 0.1], [A * 0.08, 0.95, 0.2], [-A * 0.1, 0.82, 0.05], [-A * 0.28, h - 0.12, -0.1]], 0.035, 7, 18, 0.5)
        t.caja('oscuro', 0.34, 0.06, 0.12, en(-A * 0.2, h - 0.16), 0.015).caja('lumen', 0.28, 0.025, 0.06, en(-A * 0.2, h - 0.2), 0.006)
      }
      if (medio) {
        // Cuadro de válvulas colgado de un pie, bandeja de cables y balizas de borde.
        const x = -A / 2 + 0.17, q = B / 2 - 0.42
        t.caja('oscuro', 0.12, 0.46, 0.34, en(x + 0.1, 0.62, q), 0.02).caja('frio', 0.012, 0.1, 0.16, en(x + 0.165, 0.74, q), 0.003); for (let i = 0; i < 2; i++) t.mas('oxido', new T.TorusGeometry(0.06, 0.012, 5, 14), en(x + 0.19, 0.54, q - 0.08 + i * 0.16, 0, Math.PI / 2))
        t.caja('metal', A - 0.5, 0.03, 0.2, en(0, h - 0.24, -B * 0.3), 0.008); for (let i = 0; i < 3; i++) t.tubo(i % 2 ? 'goma' : 'oxido', [[-A / 2 + 0.3, h - 0.2, -B * 0.3 - 0.06 + i * 0.06], [0, h - 0.205, -B * 0.3 - 0.05 + i * 0.05], [A / 2 - 0.3, h - 0.2, -B * 0.3 - 0.06 + i * 0.06]], 0.022, 6, 8)
        for (const a of [-1, 1]) for (const b of [-1, 1]) t.caja('brasa', 0.06, 0.035, 0.02, en(a * (A / 2 - 0.34), h - 0.08, b * (B / 2 + 0.002)), 0.005)
        if (fino) for (const b of [-1, 1]) for (let i = 0; i < Math.round(A / 0.22); i++) t.caja(i % 2 ? 'laton' : 'goma', 0.1, 0.07, 0.006, en(-A / 2 + 0.16 + i * 0.22, h - 0.15, b * (B / 2 + 0.001), 0, 0, 0.6), 0.001)
      }
      if (fino) { t.tubo('goma', [[A / 2 - 0.1, h + 0.27, B * 0.1], [A / 2 + 0.02, h - 0.2, B * 0.16], [A / 2 - 0.02, 0.3, B * 0.2], [A / 2 - 0.3, 0.04, B * 0.26]], 0.028, 6, 18, 0.5); for (let i = 0; i < 3; i++) t.caja('saco', 0.24 + r() * 0.1, 0.18, 0.2, en(-A * 0.28 + i * 0.27, 0.09, B * 0.2 + r() * 0.1, 0, r()), 0.03) }
      break
    }
    case 'contenedor': {
      const n = Math.max(6, Math.round(L / 0.24)), mat = r() < 0.55 ? 'pintura' : 'oxido', p = L - 0.3, w = p / n
      // Paredes de chapa plegada: el perfil trapecial se extruye en altura.
      const onda = new T.Shape(); onda.moveTo(-p / 2, 0)
      for (let i = 0; i < n; i++) { const x = -p / 2 + i * w; onda.lineTo(x + w * 0.18, 0); onda.lineTo(x + w * 0.32, 0.055); onda.lineTo(x + w * 0.68, 0.055); onda.lineTo(x + w * 0.82, 0) }
      onda.lineTo(p / 2, 0); onda.lineTo(p / 2, -0.04); onda.lineTo(-p / 2, -0.04); onda.closePath()
      for (const s of [-1, 1]) t.mas(mat, new T.ExtrudeGeometry(onda, { depth: h - 0.28, bevelEnabled: false }).rotateX(-Math.PI / 2), en(0, 0.14, s * (G0 / 2 - 0.09), 0, s < 0 ? 0 : Math.PI))
      t.caja(mat, L - 0.2, h - 0.12, G0 - 0.24, en(0, h / 2), 0.03, 0.7).caja(mat, L - 0.16, 0.05, G0 - 0.16, en(0, h - 0.035), 0.015)
      for (let i = 0; medio && i < Math.round(L / 0.42); i++) t.caja(mat, 0.1, 0.03, G0 - 0.26, en(-L / 2 + 0.34 + i * 0.42, h - 0.005), 0.012)
      for (const s of [-1, 1]) { for (const y of [0.075, h - 0.07]) t.caja('oscuro', L - 0.24, 0.13, 0.1, en(0, y, s * (G0 / 2 - 0.05)), 0.02).caja('oscuro', 0.1, 0.13, G0 - 0.24, en(s * (L / 2 - 0.05), y), 0.02); for (const b of [-1, 1]) { t.caja('oscuro', 0.13, h - 0.02, 0.13, en(s * (L / 2 - 0.065), h / 2, b * (G0 / 2 - 0.065)), 0.02); for (const y of [0.09, h - 0.09]) { t.caja('metal', 0.19, 0.18, 0.18, en(s * (L / 2 - 0.09), y, b * (G0 / 2 - 0.085)), 0.025); if (fino) t.mas('goma', new T.CapsuleGeometry(0.028, 0.04, 2, 6), en(s * (L / 2 - 0.09), y, b * (G0 / 2 + 0.002), 0, 0, Math.PI / 2)) } } }
      // Puertas con fallebas, bisagras y rueda de cierre.
      const X = L / 2 - 0.03
      for (const b of [-1, 1]) { t.caja(mat, 0.05, h - 0.34, G0 / 2 - 0.17, en(X, h / 2, b * (G0 / 4 - 0.035)), 0.015); if (medio) { for (const q of [0.1, 0.24]) { t.tubo('metal', [[X + 0.055, 0.17, b * q * G0 * 0.75], [X + 0.055, h - 0.17, b * q * G0 * 0.75]], 0.018, 6, 1); for (const y of [0.24, h / 2, h - 0.24]) t.caja('laton', 0.04, 0.05, 0.06, en(X + 0.05, y, b * q * G0 * 0.75), 0.008) } } }
      if (medio) { t.mas('laton', new T.TorusGeometry(0.12, 0.018, 6, 18), en(X + 0.075, h * 0.52, 0, 0, Math.PI / 2)); for (let i = 0; i < 3; i++) t.tubo('laton', [[X + 0.075, h * 0.52 + Math.cos(i * 1.047) * 0.12, Math.sin(i * 1.047) * 0.12], [X + 0.075, h * 0.52 - Math.cos(i * 1.047) * 0.12, -Math.sin(i * 1.047) * 0.12]], 0.012, 5, 1)
        for (const s of [-1, 1]) t.caja('laton', 0.46, 0.28, 0.02, en(-L * 0.24, h * 0.55, s * (G0 / 2 - 0.03)), 0.01).mas('oscuro', new T.TorusGeometry(0.08, 0.018, 4, 8), en(-L * 0.24, h * 0.55, s * (G0 / 2 - 0.015))) }
      if (fino) { // Carga amarrada encima, baja para no tapar.
        t.mas('saco', new T.CapsuleGeometry(0.1, G0 * 0.45, 4, 10), en(-L * 0.3, h + 0.07, 0, Math.PI / 2, 0, 0)).tubo('goma', [[-L * 0.3, h - 0.02, -0.18], [-L * 0.3, h + 0.18, 0], [-L * 0.3, h - 0.02, 0.18]], 0.012, 5, 10, 0.5); t.caja('oscuro', 0.32, 0.12, 0.24, en(L * 0.16, h + 0.05, G0 * 0.16, 0, 0.3), 0.02).caja('frio', 0.05, 0.02, 0.05, en(L * 0.16 + 0.08, h + 0.115, G0 * 0.16, 0, 0.3), 0.004) }
      escombros(fino ? 6 : 0, L, G0, 0.09)
      break
    }
    case 'ruina': {
      // Resto de muro: dos hojas de altura distinta y un arco partido por la mitad.
      t.caja('piedra', L, 0.14, G0 + 0.06, en(0, 0.07), 0.04)
      const c = (r() - 0.5) * L * 0.3, a1 = L / 2 + c, a2 = L / 2 - c
      t.mas('piedra', pano(a1, h, G0 * 0.8, 0.5), en(-L / 2 + a1 / 2, 0.08)).mas('piedra', pano(a2, h * 0.72, G0 * 0.7, 0.66), en(L / 2 - a2 / 2, 0.08))
      for (const x of [-L / 2 + 0.14, L / 2 - 0.14]) { const y = 0.34 + r() * 0.4; t.caja('piedra', 0.26, y, G0 + 0.1, en(x, y / 2), 0.045).caja('talla', 0.3, 0.06, G0 + 0.15, en(x, y * 0.72), 0.02) }
      if (medio) { t.caja('talla', L * 0.5, 0.06, G0 * 0.95, en(-L * 0.16, 0.4), 0.02); t.mas('talla', moldura(0.3, 0.16, 0.04, G0 * 0.9), en(-L * 0.2, 0.1)); t.caja('talla', 0.22, 0.13, 0.2, en(L * 0.24, 0.1, G0 / 2 + 0.12, 0.3, 0.6, 0.2), 0.03); t.mas('talla', new T.CylinderGeometry(0.11, 0.11, 0.42, 9), en(-L * 0.32, 0.11, -G0 / 2 - 0.13, Math.PI / 2, 0, 1.2)) }
      if (fino) { for (let i = 0; i < 5; i++) ferralla(-L / 2 + 0.3 + r() * (L - 0.6), 0.36 + r() * 0.3, (r() - 0.5) * 0.15); t.caja('oxido', 0.7, 0.05, 0.12, en(L * 0.1, 0.2, G0 / 2 + 0.05, 0.5, 0.35, 0.28), 0.01) }
      escombros(fino ? 40 : medio ? 16 : 6, L * 1.02, G0 * 0.7, 0.16)
      break
    }
    case 'barricada': {
      // Parapeto de campaña: chapas atornilladas a un bastidor y sacos terreros delante.
      const n = Math.max(2, Math.round(L / 0.8)), w = L / n
      for (let i = 0; i < n; i++) { const y = h * (0.86 + r() * 0.12); t.caja(i % 2 ? 'metal' : 'oxido', w - 0.03, y, 0.055, en(-L / 2 + (i + 0.5) * w, y / 2, G0 * 0.06, 0.13, 0, (r() - 0.5) * 0.05), 0.014); if (medio) for (const s of [-1, 1]) for (const yy of [0.12, y - 0.12]) t.mas('laton', new T.SphereGeometry(0.028, 6, 4), en(-L / 2 + (i + 0.5) * w + s * (w / 2 - 0.08), yy, G0 * 0.06 + 0.035 + (yy - y / 2) * 0.13)) }
      for (let i = 0; i <= n; i++) { const x = Math.max(-L / 2 + 0.05, Math.min(L / 2 - 0.05, -L / 2 + i * w)); t.caja('oscuro', 0.08, h + 0.06, 0.08, en(x, h / 2, -G0 * 0.02, 0.13), 0.015).caja('oscuro', 0.06, h * 0.9, 0.06, en(x, h * 0.36, -G0 * 0.27, -0.62), 0.012) }
      t.caja('oscuro', L, 0.06, 0.12, en(0, h - 0.02, G0 * 0.1), 0.015)
      const filas = medio ? 2 : 1
      for (let f = 0; f < filas; f++) { const m2 = Math.round(L / 0.36) - f; for (let i = 0; i < m2; i++) t.mas('saco', new T.CapsuleGeometry(0.085, 0.17, 4, 9).scale(1, 1, 0.95), en(-L / 2 + 0.2 + f * 0.18 + i * 0.36, 0.08 + f * 0.13, G0 * 0.34 + (r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.3, Math.PI / 2 + (r() - 0.5) * 0.12, new T.Vector3(1, 1, 1.15))) }
      if (fino) t.tubo('oxido', [[-L / 2, h + 0.05, 0.03], [-L / 4, h + 0.09, 0.05], [0, h + 0.04, 0.02], [L / 4, h + 0.1, 0.05], [L / 2, h + 0.05, 0.03]], 0.01, 4, 30, 0.5)
      break
    }
    case 'barricada-pesada': {
      // Bloque de rococemento con blindaje, aspillera y cáncamos de izado.
      const s = new T.Shape(); s.moveTo(-G0 / 2, 0); s.lineTo(G0 / 2, 0); s.lineTo(G0 / 2, 0.16); s.lineTo(G0 * 0.24, h * 0.5); s.lineTo(G0 * 0.18, h - 0.05); s.lineTo(-G0 * 0.18, h - 0.05); s.lineTo(-G0 * 0.24, h * 0.5); s.lineTo(-G0 / 2, 0.16); s.closePath()
      const n = Math.max(1, Math.round(L / 1.6)), w = L / n
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + (i + 0.5) * w
        t.mas('piedra', extruye(s, w - 0.05, 0.03), en(x, 0, 0, 0, Math.PI / 2))
        for (const q of [-1, 1]) { t.caja('metal', w * 0.7, h * 0.36, 0.045, en(x, h * 0.67, q * (G0 * 0.23), q * -0.1), 0.014); t.caja('goma', w * 0.36, 0.05, 0.03, en(x, h * 0.74, q * (G0 * 0.25)), 0.006); if (medio) for (const a of [-1, 1]) t.pernos('laton', [x + a * w * 0.31, h * 0.53, q * (G0 * 0.27)], [x + a * w * 0.31, h * 0.8, q * (G0 * 0.235)], 3, 0.026, [q * Math.PI / 2, 0, 0]); if (fino) t.caja('pintura', w * 0.8, 0.09, 0.02, en(x, h * 0.36, q * (G0 * 0.335), q * -0.57), 0.006) }
        if (medio) for (const a of [-1, 1]) t.mas('oscuro', new T.TorusGeometry(0.055, 0.016, 5, 10), en(x + a * w * 0.32, h, 0))
      }
      t.caja('oscuro', L, 0.05, G0 * 0.42, en(0, h - 0.03), 0.015)
      escombros(fino ? 7 : 2, L, G0, 0.1)
      break
    }
    case 'alambre': {
      // Caballos de frisa y concertina en hélice, con púas.
      const v = Math.round(L / 0.17), pts: number[][] = []
      for (let i = 0; i <= v * 8; i++) { const a = (i / 8) * Math.PI * 2; pts.push([-L / 2 + (i / (v * 8)) * L, h * 0.52 + Math.sin(a) * h * 0.46, Math.cos(a) * Math.min(G0 * 0.45, 0.3)]) }
      t.tubo('metal', pts, 0.011, medio ? 4 : 3, v * (medio ? 14 : 8), 0.5)
      if (medio) for (let i = 0; i < v * 3; i++) { const p = pts[Math.min(pts.length - 1, Math.floor((i / (v * 3)) * pts.length))]; t.caja('metal', 0.075, 0.009, 0.009, en(p[0], p[1], p[2], r() * 3, r() * 3, r() * 3), 0.001) }
      const m2 = Math.max(2, Math.round(L / 1.3) + 1)
      for (let i = 0; i < m2; i++) { const x = -L / 2 + 0.06 + (i * (L - 0.12)) / (m2 - 1); for (const s of [-1, 1]) t.caja('oxido', 0.06, h * 1.75, 0.06, en(x, h * 0.72, 0, s * 0.55), 0.012) }
      t.caja('oxido', L, 0.05, 0.05, en(0, h * 0.72), 0.01)
      break
    }
    default: t.caja('piedra', z.an, h, z.al, en(0, h / 2), 0.05)
  }
  return t.terminar(m, g)
}

/**
 * Restos planos entre las piezas: cráteres, desagües, chapas, casquillos y cables. Nada pasa de una décima de pulgada, así que
 * ni estorba ni engaña a la línea de visión; sirve para que el suelo aguante una cámara a ras de bota.
 */
export function construirRestos(ps: Pieza[], libres: { x: number; y: number }[], semilla: string, suelo: string, m: Materiales, detalle: 0 | 1 | 2): T.Group {
  const t = new Taller(), r = azarDe(semilla + suelo), g = new T.Group(), fino = detalle > 1
  if (!detalle) return g
  const cabe = (x: number, y: number, a: number) => Math.abs(x) < 14.6 - a && Math.abs(y) < 10.6 - a && !libres.some((o) => Math.hypot(o.x - 15 - x, o.y - 11 - y) < a + 1.2) && !ps.some((z) => distanciaPieza({ x: x + 15, y: y + 11 }, z) < a + 0.05)
  const sitio = (a: number): [number, number] | null => { for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 29, y = (r() - 0.5) * 21; if (cabe(x, y, a)) return [x, y] } return null }
  const veces = (n: number, a: number, f: (x: number, y: number) => void) => { for (let i = 0; i < n; i++) { const q = sitio(a); if (q) f(...q) } }
  // Cráteres: anillo de cascotes y fondo hollinado.
  veces(fino ? 7 : 3, 0.9, (x, y) => { const k = 0.45 + r() * 0.35; for (let i = 0; i < (fino ? 26 : 12); i++) { const a = r() * 6.28, q = k * (0.8 + r() * 0.45), s = 0.02 + r() * 0.05; t.mas('piedra', cascote(r, s), en(x + Math.cos(a) * q, s * 0.3, y + Math.sin(a) * q, r() * 3, r() * 3)) } t.mas('sombra', new T.PlaneGeometry(k * 2.5, k * 2.5), en(x, 0.012, y, -Math.PI / 2)) })
  // Desagües con parrilla y chapas de registro atornilladas.
  veces(fino ? 6 : 3, 0.6, (x, y) => { const a = r() < 0.5 ? 0 : Math.PI / 2, M = en(x, 0, y, 0, a); const c = (mat: 'oscuro' | 'metal' | 'goma', w: number, h: number, l: number, px: number, py: number, pz: number) => t.caja(mat, w, h, l, M.clone().multiply(en(px, py, pz)), 0.006); c('goma', 0.86, 0.012, 0.5, 0, 0.008, 0); for (let i = 0; i < 9; i++) c('metal', 0.026, 0.026, 0.46, -0.36 + i * 0.09, 0.02, 0); for (const s of [-1, 1]) { c('oscuro', 0.92, 0.035, 0.05, 0, 0.018, s * 0.26); c('oscuro', 0.05, 0.035, 0.5, s * 0.44, 0.018, 0) } })
  veces(fino ? 8 : 3, 0.55, (x, y) => { const a = r() * 3, w = 0.5 + r() * 0.35, l = 0.4 + r() * 0.3, M = en(x, 0.014, y, 0, a); t.caja(r() < 0.5 ? 'oxido' : 'metal', w, 0.03, l, M, 0.01); if (fino) for (const i of [-1, 1]) for (const j of [-1, 1]) t.mas('laton', new T.SphereGeometry(0.02, 6, 3), M.clone().multiply(en(i * (w / 2 - 0.05), 0.016, j * (l / 2 - 0.05)))) })
  // Charcos y manchas de aceite.
  veces(fino ? 10 : 4, 0.6, (x, y) => t.mas('charco', new T.CylinderGeometry(0.3 + r() * 0.3, 0.34 + r() * 0.3, 0.006, 22), en(x, 0.006, y, 0, r() * 3, 0, new T.Vector3(1 + r() * 0.5, 1, 0.6 + r() * 0.4))))
  // Regueros de casquillos y cascotes sueltos.
  veces(fino ? 9 : 3, 0.35, (x, y) => { for (let i = 0; i < 9; i++) t.mas('laton', new T.CylinderGeometry(0.014, 0.014, 0.07, 6), en(x + (r() - 0.5) * 0.6, 0.016, y + (r() - 0.5) * 0.45, Math.PI / 2, 0, r() * 6)) })
  veces(fino ? 90 : 24, 0.08, (x, y) => { const s = 0.02 + r() * r() * 0.07; t.mas(r() < 0.8 ? 'piedra' : 'oscuro', cascote(r, s), en(x, s * 0.3, y, r() * 3, r() * 3)) })
  // Mangueras a ras de suelo, de pieza a pieza.
  if (fino) veces(5, 0.5, (x, y) => { const a = r() * 6.28, pts: number[][] = []; for (let i = 0; i < 5; i++) { const px = x + Math.cos(a) * i * 0.7 + Math.sin(i * 2.1) * 0.22, py = y + Math.sin(a) * i * 0.7 + Math.cos(i * 1.7) * 0.22; if (!cabe(px, py, 0.05)) break; pts.push([px, 0.026, py]) } if (pts.length > 2) t.tubo('goma', pts, 0.026, 6, 26, 0.5) })
  t.terminar(m, g); g.traverse((o) => { o.castShadow = false })
  return g
}
