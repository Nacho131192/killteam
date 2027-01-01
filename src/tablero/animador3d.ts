/**
 * Da vida a una miniatura: monta su esqueleto, reproduce los clips de su familia sumándolos a la pose esculpida y mantiene la
 * mano izquierda en el arma. Es solo aspecto; el motor decide antes qué ha pasado.
 */
import * as T from 'three'
import type { Molde } from './miniaturas'

export type Gesto = 'reposo' | 'apuntar' | 'disparo' | 'recarga' | 'golpe' | 'impacto' | 'caer' | 'celebrar' | 'mover'
/** Cuánto suelta el arma la mano izquierda en cada clip, de 0 a 1 según avanza. */
const SUELTA: Partial<Record<Gesto, (t: number) => number>> = { recarga: (t) => T.MathUtils.smoothstep(t, 0.12, 0.2) * (1 - T.MathUtils.smoothstep(t, 0.56, 0.68)), celebrar: (t) => T.MathUtils.smoothstep(t, 0, 0.16) * (1 - T.MathUtils.smoothstep(t, 0.84, 1)), caer: (t) => T.MathUtils.smoothstep(t, 0.2, 0.45), golpe: () => 0 }

export class Animador {
  malla: T.SkinnedMesh
  private mezcla: T.AnimationMixer; private acc = new Map<Gesto, T.AnimationAction>(); private ahora: Gesto = 'reposo'; private base: Gesto = 'reposo'
  private h = new Map<string, T.Bone>(); private asidero: T.Vector3 | null = null; private l1 = 0; private l2 = 0
  private a = new T.Vector3(); private b = new T.Vector3(); private c = new T.Vector3(); private m = new T.Vector3(); private e = new T.Vector3(); private q = new T.Quaternion(); private q2 = new T.Quaternion(); private p0 = new T.Vector3(); private p1 = new T.Vector3()
  constructor(m: Molde, mat: T.Material, fase: number) {
    const bs = m.huesos.map((h) => { const b = new T.Bone(); b.name = h.nombre; b.position.copy(h.pos); this.h.set(h.nombre, b); return b })
    m.huesos.forEach((h, i) => { if (h.padre >= 0) bs[h.padre].add(bs[i]) })
    this.malla = new T.SkinnedMesh(m.niveles[2] ?? m.niveles[0], mat)
    this.malla.add(bs[0]); this.malla.updateMatrixWorld(true)
    this.malla.bind(new T.Skeleton(bs), new T.Matrix4())
    // La caja de la pose esculpida, con margen para los gestos: no hace falta recalcularla en cada fotograma.
    this.malla.boundingSphere = new T.Sphere(new T.Vector3(0, m.ficha.alto * 0.45, 0), m.ficha.alto * 1.3); this.malla.frustumCulled = true
    this.mezcla = new T.AnimationMixer(this.malla)
    for (const c of m.clips) {
      const x = this.mezcla.clipAction(c), bucle = c.name === 'reposo' || c.name === 'mover'
      x.loop = bucle ? T.LoopRepeat : T.LoopOnce; x.clampWhenFinished = true
      this.acc.set(c.name as Gesto, x)
    }
    const r = this.acc.get('reposo'); if (r) { r.play(); r.time = (fase / 6.28) * r.getClip().duration }
    if (m.ficha.dos && this.h.has('arma_d') && this.h.has('mano_i')) {
      const g = (n: string, v: T.Vector3) => this.h.get(n)!.getWorldPosition(v)
      this.asidero = g('mano_i', new T.Vector3()).sub(g('arma_d', this.a))
      this.l1 = g('brazo_i', this.a).distanceTo(g('ante_i', this.b)); this.l2 = this.b.distanceTo(g('mano_i', this.c))
    }
    this.avanzar(0)
  }
  get activo() { const g = this.ahora; return g !== 'reposo' && g !== 'apuntar' ? true : this.fundiendo > 0 }
  private fundiendo = 0
  /** Postura de fondo a la que se vuelve: en reposo, encarando o en marcha. */
  fondo(g: 'reposo' | 'apuntar' | 'mover') { if (this.base === g) return; const libre = this.ahora === this.base; this.base = g; if (libre) this.pasar(g, 0.28) }
  gesto(g: Gesto, ritmo = 1) { if (this.ahora === 'caer' && g !== 'reposo') return; if (!this.acc.has(g)) return; this.pasar(g, g === 'impacto' || g === 'disparo' ? 0.05 : 0.14, ritmo) }
  dura(g: Gesto) { return this.acc.get(g)?.getClip().duration ?? 0 }
  /** Deja la figura como recién puesta en la mesa. */
  levantar() { this.ahora = this.base; this.mezcla.stopAllAction(); this.acc.get(this.base)?.reset().play(); this.avanzar(0) }
  private pasar(g: Gesto, t: number, ritmo = 1) {
    const de = this.acc.get(this.ahora), a = this.acc.get(g); if (!a) return
    this.ahora = g; this.fundiendo = t
    a.reset(); a.timeScale = ritmo; a.enabled = true; a.setEffectiveWeight(1); a.play()
    if (de && de !== a) a.crossFadeFrom(de, t, false)
  }
  avanzar(dt: number) {
    this.mezcla.update(dt); this.fundiendo = Math.max(0, this.fundiendo - dt)
    const a = this.acc.get(this.ahora)
    if (a && this.ahora !== this.base && this.ahora !== 'caer' && a.time >= a.getClip().duration - 0.001) this.pasar(this.base, 0.22)
    if (this.asidero) this.agarrar(a ? (SUELTA[this.ahora]?.(a.time / Math.max(0.01, a.getClip().duration)) ?? 0) : 0)
  }
  /** Brazo izquierdo resuelto en dos tramos para que la mano no se despegue del guardamanos. */
  private agarrar(suelta: number) {
    if (suelta > 0.98) return
    const H = this.h, br = H.get('brazo_i')!, an = H.get('ante_i')!, ma = H.get('mano_i')!, ar = H.get('arma_d')!
    this.malla.skeleton.bones[0].updateMatrixWorld(true)
    const meta = this.m.copy(this.asidero!).applyMatrix4(ar.matrixWorld)
    br.getWorldPosition(this.a); an.getWorldPosition(this.b); ma.getWorldPosition(this.c)
    const d = this.e.subVectors(meta, this.a), esc = this.malla.getWorldScale(this.p0).x, l1 = this.l1 * esc, l2 = this.l2 * esc, l = T.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + 0.001, (l1 + l2) * 0.999)
    d.normalize()
    const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), polo = this.p1.subVectors(this.b, this.a); polo.addScaledVector(d, -polo.dot(d))
    if (polo.lengthSq() < 1e-8) polo.set(0, -1, 0).addScaledVector(d, d.y); polo.normalize()
    const codo = this.p0.copy(this.a).addScaledVector(d, x).addScaledVector(polo, h)
    const girar = (hueso: T.Bone, de: T.Vector3, a: T.Vector3) => { this.q.setFromUnitVectors(de.normalize(), a.normalize()); if (suelta > 0) this.q.slerp(this.q2.identity(), suelta); const w = hueso.getWorldQuaternion(new T.Quaternion()).premultiply(this.q), pa = hueso.parent!.getWorldQuaternion(new T.Quaternion()).invert(); hueso.quaternion.copy(pa.multiply(w)) }
    girar(br, this.b.clone().sub(this.a), codo.clone().sub(this.a)); br.updateMatrixWorld(true)
    an.getWorldPosition(this.b); ma.getWorldPosition(this.c)
    girar(an, this.c.clone().sub(this.b), meta.clone().sub(this.b)); an.updateMatrixWorld(true)
  }
  /** Altura de los ojos tras el gesto, para que la cámara de punto de vista respire con la figura. */
  cabeza(v: T.Vector3) { const c = this.h.get('cabeza'); return c ? c.getWorldPosition(v) : null }
  soltar() { this.mezcla.stopAllAction(); this.mezcla.uncacheRoot(this.malla); this.malla.skeleton.dispose() }
}
