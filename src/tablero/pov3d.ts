/**
 * Cámara de punto de vista: sube a los ojos del agente, deja mirar alrededor y coloca sobre cada enemigo la marca que
 * dicta el motor de reglas. Aquí no se decide qué se ve: los estados llegan calculados de `motor/mirada.ts`.
 */
import * as T from 'three'
import type { EstadoMirada } from '../motor/mirada'

export interface Marca { id: string; estado: EstadoMirada; titulo: string; detalle: string; elegido: boolean }
/** Altura de juego a la que tapan muros y pilares; en la mesa se dibujan más bajos para no esconder las figuras. */
export const ALTO_REAL: Record<string, number> = { muro: 5, pilar: 5 }
const LIMITE = 1.15, suave = (t: number) => t * t * (3 - 2 * t)
const SIMBOLO: Record<EstadoMirada, string> = { libre: 'M24 4v9M24 35v9M4 24h9M35 24h9', parcial: 'M24 4v9M4 24h9M35 24h9', cubierto: 'M8 30h32v10H8Z', vedado: 'M10 38 38 10', tapado: 'M12 12 36 36M36 12 12 36' }

export class Pov {
  id: string; yaw = 0; pitch = -0.04; fov = 62
  /** 0 en la mesa, 1 en los ojos */
  k = 0; sale = false
  private yawA: number | null = null; private pitchA = 0
  private de = new T.Vector3(); private deQ = new T.Quaternion(); private deFov: number
  private ojo = new T.Vector3(); private q = new T.Quaternion(); private e = new T.Euler(0, 0, 0, 'YXZ')
  private els = new Map<string, HTMLElement>()
  constructor(id: string, cam: T.PerspectiveCamera, private capa: HTMLElement) { this.id = id; this.deFov = cam.fov; this.de.copy(cam.position); this.deQ.copy(cam.quaternion) }
  /** Cambia de agente sin volver a la mesa: la cámara viaja de unos ojos a otros. */
  pasar(id: string, cam: T.PerspectiveCamera) { this.id = id; this.de.copy(cam.position); this.deQ.copy(cam.quaternion); this.deFov = cam.fov; this.k = 0 }
  mirarA(p: T.Vector3, ya = false) {
    const d = p.clone().sub(this.ojo), y = Math.atan2(-d.x, -d.z), t = T.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -LIMITE, LIMITE)
    if (ya) { this.yaw = y; this.pitch = t; this.yawA = null } else { this.yawA = this.yaw + Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)); this.pitchA = t }
  }
  girar(dx: number, dy: number) { this.yawA = null; const s = (this.fov / 62) * 0.0042; this.yaw += dx * s; this.pitch = T.MathUtils.clamp(this.pitch + dy * s, -LIMITE, LIMITE) }
  /** Aumento de la óptica, entre 24 y 78 grados de campo */
  optica(k: number) { this.fov = T.MathUtils.clamp(this.fov / k, 24, 78) }
  ponerOjo(p: T.Vector3) { this.ojo.copy(p) }
  get rumbo() { return Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)) }
  /** Vuelve a donde estaba la cámara de la mesa. */
  salir(pos: T.Vector3, giro: T.Quaternion, fov: number) { this.sale = true; this.de.copy(pos); this.deQ.copy(giro); this.deFov = fov; this.soltar() }
  /** Devuelve si sigue moviéndose. */
  avanzar(dt: number, cam: T.PerspectiveCamera, ya: boolean, alto: number): boolean {
    const meta = this.sale ? 0 : 1, antes = this.k
    this.k = ya ? meta : T.MathUtils.clamp(this.k + (this.sale ? -dt : dt) / 0.95, 0, 1)
    let vivo = this.k !== antes
    if (this.yawA !== null) { const a = 1 - Math.exp(-dt * 7); this.yaw += (this.yawA - this.yaw) * a; this.pitch += (this.pitchA - this.pitch) * a; if (Math.abs(this.yawA - this.yaw) + Math.abs(this.pitchA - this.pitch) < 0.002) this.yawA = null; vivo = true }
    const s = suave(this.k)
    this.e.set(this.pitch, this.yaw, 0); this.q.setFromEuler(this.e)
    // Un arco de grúa: baja por encima del terreno en lugar de atravesarlo.
    cam.position.lerpVectors(this.de, this.ojo, s); cam.position.y += Math.sin(s * Math.PI) * Math.min(3, this.de.distanceTo(this.ojo) * 0.09)
    cam.quaternion.slerpQuaternions(this.deQ, this.q, suave(T.MathUtils.clamp((this.k - 0.12) / 0.88, 0, 1)))
    // En vertical, el campo se mide a lo ancho para que quepa lo mismo.
    const f = cam.aspect < 1 ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(this.fov) / 2) * Math.min(1.35, 1 / Math.max(0.62, cam.aspect)))) : this.fov
    const fov = T.MathUtils.lerp(this.deFov, f, s)
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; vivo = true }
    cam.near = this.k > 0.6 ? 0.06 : 1; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    void alto
    return vivo
  }
  /** Retícula sobre cada enemigo; quien queda fuera del cuadro se señala en el borde. */
  marcar(ms: Marca[], donde: (id: string) => { pies: T.Vector3; alto: number; r: number } | null, cam: T.PerspectiveCamera, w: number, h: number, pulsar: (id: string) => void) {
    const ver = new Set(ms.map((m) => m.id)), v = new T.Vector3(), c = new T.Vector3()
    for (const [id, el] of this.els) if (!ver.has(id)) { el.remove(); this.els.delete(id) }
    const f = h / (2 * Math.tan(T.MathUtils.degToRad(cam.fov) / 2)), libres: { x: number; y: number }[] = []
    // De cerca a lejos: si dos rótulos chocan, el más lejano se aparta hacia arriba.
    for (const m of ms) {
      const d = donde(m.id)
      let el = this.els.get(m.id)
      if (!d || this.k < 0.85) { if (el) el.hidden = true; continue }
      if (!el) {
        el = document.createElement('button'); (el as HTMLButtonElement).type = 'button'; el.className = 'mira-pov'; el.tabIndex = -1
        el.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="cantos" d="M4 15V4h11M33 4h11v11M44 33v11H33M15 44H4V33"/><path class="signo"/></svg><span><strong></strong><small></small></span><i></i>'
        const id = m.id; el.addEventListener('click', () => pulsar(id)); this.capa.append(el); this.els.set(m.id, el)
      }
      if (el.dataset.e !== m.estado) { el.dataset.e = m.estado; el.querySelector('.signo')!.setAttribute('d', SIMBOLO[m.estado]) }
      const [n, s] = el.querySelectorAll('strong, small'); if (n.textContent !== m.titulo) n.textContent = m.titulo; if (s.textContent !== m.detalle) s.textContent = m.detalle
      el.toggleAttribute('data-elegido', m.elegido)
      c.copy(d.pies); c.y += d.alto * 0.5
      const lejos = v.copy(c).applyMatrix4(cam.matrixWorldInverse).z
      v.copy(c).project(cam)
      const dentro = lejos < -0.1 && Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.97
      el.hidden = false; el.toggleAttribute('data-fuera', !dentro)
      if (dentro) {
        const a = T.MathUtils.clamp((Math.max(d.alto, d.r * 2) * f) / -lejos, 34, h * 0.8), x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h
        let sube = 0
        while (libres.some((o) => Math.abs(o.x - x) < 138 && Math.abs(o.y - (y - a / 2 - sube)) < 46) && sube < 190) sube += 24
        // Bajo la cabecera no cabe un rótulo: ese enemigo se queda con su marco, y su nombre sale al tocarlo.
        const cabe = y - a / 2 - sube - 46 > Math.min(74, h * 0.16)
        el.toggleAttribute('data-mudo', !cabe && !m.elegido); if (!cabe) sube = Math.max(0, Math.min(sube, y - a / 2 - 46 - Math.min(74, h * 0.16)))
        if (cabe || m.elegido) libres.push({ x, y: y - a / 2 - sube })
        el.style.setProperty('--lado', `${a.toFixed(0)}px`); el.style.setProperty('--sube', `${sube}px`); el.style.setProperty('--gira', '0deg')
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
      } else {
        el.removeAttribute('data-mudo')
        // Detrás de la cámara la proyección sale invertida: se usa el lado hacia el que hay que girar.
        v.copy(c).applyMatrix4(cam.matrixWorldInverse)
        const izq = v.x < 0, y = T.MathUtils.clamp(h / 2 - (v.y / Math.max(0.5, Math.hypot(v.x, v.z))) * f * 0.5, h * 0.24, h * 0.62)
        let yy = y
        while (libres.some((o) => (o.x < w / 2) === izq && (o.x < 60 || o.x > w - 60) && Math.abs(o.y - yy) < 40) && yy < h * 0.78) yy += 42
        libres.push({ x: izq ? 24 : w - 24, y: yy })
        el.style.setProperty('--gira', izq ? '180deg' : '0deg'); el.toggleAttribute('data-izq', izq)
        el.style.transform = izq ? `translate(8px, ${yy.toFixed(1)}px) translate(0, -50%)` : `translate(${(w - 8).toFixed(1)}px, ${yy.toFixed(1)}px) translate(-100%, -50%)`
      }
    }
  }
  soltar() { this.els.forEach((e) => e.remove()); this.els.clear() }
}
