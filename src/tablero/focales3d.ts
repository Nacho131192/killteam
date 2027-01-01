/**
 * Las grandes piezas de la nave, modeladas en Blender: un coloso, un reactor, un pórtico con rosetón y una grúa. Rodean la mesa
 * y dan escala; nunca entran en el tablero, así que no cuentan para la línea de visión.
 */
import * as T from 'three'
import { pintarMini, type Forja, type MatMini, type Molde } from './miniaturas'
import type { Perfil } from './perfiles'

const PINTURA = { placa: '#77706a', tela: '#4a4038', luz: '#ff9a48', piel: '#77706a', pelo: '#3b332b', carne: '#8d8272', cuero: '#4a3a2a', metal: '#5f6870', oro: '#9a7638' }
const PISO = -3.4
/** Nombre, altura, sitio, giro, escala y color de la luz */
const SITIOS: [string, number, number, number, number, number, string][] = [
  ['roseton', 13, 0, -29, 0, 1.3, '#9fc2ff'], ['coloso', 13.5, -27, -20, 0.75, 1.15, '#ff9a48'], ['coloso', 13.5, 27, -20, -0.75, 1.15, '#ff9a48'],
  ['reactor', 9.8, -29, 9, Math.PI / 2 + 0.2, 1.2, '#63e0ff'], ['grua', 11, 29, 9, -Math.PI / 2 - 0.25, 1.15, '#ffb054'], ['reactor', 9.8, 24, 25, Math.PI + 0.6, 1.05, '#63e0ff'], ['roseton', 13, 0, 31, Math.PI, 1.2, '#9fc2ff'], ['grua', 11, -24, 25, Math.PI - 0.5, 1.05, '#ffb054'],
]
export class Focales {
  grupo = new T.Group()
  private piezas: { m: T.Mesh<T.BufferGeometry, MatMini>; molde: Molde; n: number; alto: number }[] = []
  private vivo = true
  constructor(f: Perfil, forja: Forja, ruido: T.Texture, t: { value: number }, listo: () => void) {
    if (!f.nave) return
    for (const [nombre, alto, x, z, g, k, luz] of SITIOS) void forja.focal(nombre, alto, { ...PINTURA, luz }).then((molde) => {
      if (!molde || !this.vivo) return
      const mat = pintarMini(molde, 'leal', ruido, t, { rico: true, brillo: f.post, fase: 0, polvo: 0x2b2722, piedra: true }), m = new T.Mesh(molde.niveles[1], mat)
      m.position.set(x, PISO, z); m.rotation.y = g; m.scale.setScalar(k); m.receiveShadow = true
      this.grupo.add(m); this.piezas.push({ m, molde, n: 1, alto: alto * k }); listo()
    })
  }
  /** Detalle según la distancia; las que quedan entre la cámara y la mesa se apartan. */
  ajustar(cam: T.PerspectiveCamera, dentro: boolean) {
    const c = cam.position
    for (const p of this.piezas) {
      const q = p.m.position, d = c.distanceTo(q)
      p.m.visible = dentro || (q.x * c.x + q.z * c.z) / Math.max(1, Math.hypot(c.x, c.z)) < 15
      const n = d < 17 ? 0 : d < 46 ? 1 : 2
      if (n !== p.n && p.molde.niveles[n]) { p.n = n; p.m.geometry = p.molde.niveles[n] }
    }
  }
  dispose() { this.vivo = false; for (const p of this.piezas) { p.molde.niveles.forEach((n) => n.dispose()); p.m.material.dispose() } }
}
