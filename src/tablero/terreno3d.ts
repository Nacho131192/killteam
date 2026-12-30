import * as T from 'three'
import type { Pieza } from '../motor/geometria'

/** Altura visual de cada tipo: algo menor que la de juego para no tapar las fichas. */
export const ALTURA: Record<string, number> = { muro: 2.5, pilar: 3, contenedor: 1.25, plataforma: 1.3, ruina: 0.75, barricada: 0.7, 'barricada-pesada': 1, alambre: 0.45 }
export interface Materiales { piedra: T.MeshStandardMaterial; metal: T.MeshStandardMaterial; oscuro: T.MeshStandardMaterial; oxido: T.MeshStandardMaterial; laton: T.MeshStandardMaterial }

export function crearMateriales(cargador: T.TextureLoader, aniso: number): Materiales {
  const tex = (n: string, color: boolean, rep = 0.25) => { const t = cargador.load(`./arte/${n}.webp`); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = aniso; if (color) t.colorSpace = T.SRGBColorSpace; return t }
  const m = (c: string, n: string, color: number, rough: number, metal: number, rep?: number) => new T.MeshStandardMaterial({ map: tex(c, true, rep), normalMap: tex(n, false, rep), color, roughness: rough, metalness: metal })
  return {
    piedra: m('t-piedra', 'n-piedra', 0xd8d0c2, 0.92, 0), metal: m('t-metal', 'n-metal', 0xb4bcc6, 0.62, 0.4, 0.4), oscuro: m('t-metal', 'n-metal', 0x868d95, 0.55, 0.45, 0.4),
    oxido: m('t-metal', 'n-metal', 0xc79a74, 0.72, 0.25, 0.4), laton: new T.MeshStandardMaterial({ color: 0xc79a4b, roughness: 0.35, metalness: 0.65 }),
  }
}
/** Azar repetible por pieza, para que las ruinas no cambien de forma al redibujar. */
const azarDe = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296) }
/** UV en pulgadas, para que la textura tenga la misma escala en toda pieza. */
export function uvMundo(g: T.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); uv.set(ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)], i * 2) }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return g
}
const caja = (x: number, y: number, z: number) => uvMundo(new T.BoxGeometry(x, y, z))

export function construirPieza(z: Pieza, m: Materiales): T.Group {
  const g = new T.Group(), r = azarDe(z.id + z.tipo + z.an + z.al), largo = Math.max(z.an, z.al), grueso = Math.min(z.an, z.al), h = ALTURA[z.tipo] ?? 1
  const pon = (geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, zz = 0, ry = 0) => { const k = new T.Mesh(geo, mat); k.position.set(x, y, zz); k.rotation.y = ry; k.castShadow = k.receiveShadow = true; cuerpo.add(k); return k }
  const cuerpo = new T.Group()
  g.add(cuerpo)
  // Las piezas alargadas se modelan a lo largo de X y se giran si su lado largo es el otro.
  const gira = z.al > z.an && ['muro', 'ruina', 'barricada', 'barricada-pesada', 'alambre', 'contenedor'].includes(z.tipo)
  if (gira) cuerpo.rotation.y = Math.PI / 2
  const perfil = (alto: number, rotura: number) => { const s = new T.Shape(); s.moveTo(-largo / 2, 0); s.lineTo(largo / 2, 0); s.lineTo(largo / 2, alto * (0.75 + r() * 0.25)); const n = Math.max(3, Math.round(largo * 1.6)); for (let i = 1; i < n; i++) s.lineTo(largo / 2 - (i / n) * largo, alto * (1 - r() * rotura)); s.lineTo(-largo / 2, alto * (0.7 + r() * 0.3)); s.closePath(); return s }
  const extruye = (s: T.Shape, an: number) => uvMundo(new T.ExtrudeGeometry(s, { depth: an, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).translate(0, 0, -an / 2))
  const ojiva = (x: number, y: number, an: number, al: number) => { const s = new T.Path(); s.moveTo(x, y); s.lineTo(x, y + al * 0.6); s.quadraticCurveTo(x, y + al * 0.9, x + an / 2, y + al); s.quadraticCurveTo(x + an, y + al * 0.9, x + an, y + al * 0.6); s.lineTo(x + an, y); s.closePath(); return s }
  switch (z.tipo) {
    case 'muro': {
      // Nicho ojival en las caras y un alma maciza detrás: el muro tapa la vista, como dicen sus reglas.
      const s = perfil(h, 0.3), n = Math.max(1, Math.floor(largo / 1.5)), paso = largo / n
      for (let i = 0; i < n; i++) s.holes.push(ojiva(-largo / 2 + i * paso + paso * 0.24, 0.35, paso * 0.52, h * 0.5))
      pon(extruye(s, grueso), m.piedra)
      pon(caja(largo * 0.96, h * 0.68, grueso * 0.3), m.piedra, 0, h * 0.34)
      for (let i = 0; i <= n; i++) pon(caja(0.24, h * (0.72 + r() * 0.2), grueso + 0.26), m.piedra, -largo / 2 + i * paso, h * 0.38)
      break
    }
    case 'pilar': {
      const k = Math.min(z.an, z.al) / 2
      pon(uvMundo(new T.CylinderGeometry(k * 1.12, k * 1.25, 0.35, 8)), m.piedra, 0, 0.175)
      pon(uvMundo(new T.CylinderGeometry(k * 0.78, k * 0.86, h - 0.6, 8)), m.piedra, 0, h / 2)
      pon(uvMundo(new T.CylinderGeometry(k * 1.1, k * 0.8, 0.32, 8)), m.piedra, 0, h - 0.2)
      for (let i = 0; i < 2; i++) pon(new T.TorusGeometry(k * 0.86, 0.06, 6, 20).rotateX(Math.PI / 2), m.oscuro, 0, 0.8 + i * 1.3)
      break
    }
    case 'plataforma': {
      pon(caja(z.an, 0.14, z.al), m.metal, 0, h - 0.07)
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pon(caja(0.3, h - 0.1, 0.3), m.oscuro, a * (z.an / 2 - 0.2), (h - 0.1) / 2, b * (z.al / 2 - 0.2)); pon(caja(0.12, 0.5, 0.12), m.laton, a * (z.an / 2 - 0.08), h + 0.24, b * (z.al / 2 - 0.08)) }
      for (const [x, zz, a, b] of [[0, -1, z.an, 0.07], [0, 1, z.an, 0.07], [-1, 0, 0.07, z.al], [1, 0, 0.07, z.al]] as number[][]) pon(caja(a, 0.07, b), m.oscuro, x * (z.an / 2 - 0.08), h + 0.44, zz * (z.al / 2 - 0.08))
      for (let i = 0; i < 5; i++) pon(caja(z.an - 0.3, 0.05, 0.09), m.oscuro, 0, h + 0.02, -z.al / 2 + ((i + 1) * z.al) / 6)
      break
    }
    case 'contenedor': {
      pon(caja(largo, h, grueso), m.oxido, 0, h / 2)
      const n = Math.max(4, Math.round(largo / 0.36))
      for (let i = 0; i < n; i++) pon(caja(0.13, h * 0.84, grueso + 0.1), m.oxido, -largo / 2 + ((i + 0.5) * largo) / n, h / 2)
      for (const a of [-1, 1]) for (const b of [-1, 1]) pon(caja(0.17, h + 0.08, 0.17), m.oscuro, (a * largo) / 2, h / 2, (b * grueso) / 2)
      break
    }
    case 'ruina': {
      pon(extruye(perfil(h, 0.65), grueso), m.piedra)
      for (let i = 0; i < 6; i++) { const t = 0.12 + r() * 0.2; pon(uvMundo(new T.DodecahedronGeometry(t, 0).toNonIndexed()), m.piedra, (r() - 0.5) * largo, t * 0.5, (r() < 0.5 ? -1 : 1) * (grueso / 2 + r() * 0.35), r() * 3) }
      break
    }
    case 'barricada': case 'barricada-pesada': {
      const pesada = z.tipo !== 'barricada'
      pon(caja(largo, h, grueso * 0.55), pesada ? m.metal : m.oxido, 0, h / 2).rotation.x = pesada ? 0 : 0.14
      for (const a of [-1, 0, 1]) pon(caja(0.16, h + 0.1, grueso), m.oscuro, a * (largo / 2 - 0.12), h / 2)
      pon(caja(largo + 0.1, 0.1, grueso * 0.7), m.oscuro, 0, h)
      break
    }
    case 'alambre': {
      for (let i = 0; i < Math.round(largo / 0.24); i++) { const t = pon(new T.TorusGeometry(h / 2, 0.022, 4, 12), m.metal, -largo / 2 + i * 0.24 + 0.12, h / 2); t.rotation.set(0, Math.PI / 2 + (r() - 0.5) * 0.7, 0) }
      for (const a of [-1, 1]) pon(caja(0.09, h * 1.5, 0.09), m.oscuro, (a * largo) / 2, h * 0.7)
      break
    }
    default: pon(caja(z.an, h, z.al), m.piedra, 0, h / 2)
  }
  return g
}
