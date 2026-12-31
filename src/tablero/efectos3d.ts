import * as T from 'three'
import type { Proyectil } from '../motor/animaciones'

const N = 900
/** Reserva fija de partículas: chispas, llamas y brasas suman luz; el humo la tapa. */
export class Efectos3D {
  puntos: T.Points
  vivas = 0
  private pos = new Float32Array(N * 3); private vel = new Float32Array(N * 3); private vida = new Float32Array(N); private dura = new Float32Array(N); private col = new Float32Array(N * 3); private tam = new Float32Array(N); private grav = new Float32Array(N)
  private i = 0
  private g = new T.BufferGeometry()
  constructor(escala: { value: number }, humo?: { ruido: T.Texture }) {
    this.g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); this.g.setAttribute('color', new T.BufferAttribute(this.col, 3)); this.g.setAttribute('tam', new T.BufferAttribute(this.tam, 1)); this.g.setAttribute('vida', new T.BufferAttribute(this.vida, 1))
    this.puntos = new T.Points(this.g, humo ? new T.ShaderMaterial({
      uniforms: { escala, ruido: { value: humo.ruido } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 color; attribute float tam; attribute float vida; uniform float escala; varying vec3 vC; varying float vV; varying vec2 vS; void main(){ vC=color; vV=vida; vS=position.xz*.13; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=vida>0.?tam*(1.5-vida*.95)*escala/-p.z:0.; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform sampler2D ruido; varying vec3 vC; varying float vV; varying vec2 vS; void main(){ vec2 q=gl_PointCoord-.5; float n=texture2D(ruido,q*.55+vS).r; float d=length(q)*2.+(n-.5)*.9; float a=(1.-smoothstep(.15,1.,d))*smoothstep(0.,.35,vV)*(1.-smoothstep(.9,1.,vV))*.55; if(a<.01) discard; gl_FragColor=vec4(vC*(.55+n*.75),a);\n#include <colorspace_fragment>\n}',
    }) : new T.ShaderMaterial({
      uniforms: { escala }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute vec3 color; attribute float tam; attribute float vida; uniform float escala; varying vec3 vC; varying float vV; void main(){ vC=color; vV=vida; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=vida>0.?tam*(.4+.6*vida)*escala/-p.z:0.; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'varying vec3 vC; varying float vV; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-d),1.7)*vV; if(a<.01) discard; gl_FragColor=vec4(vC*(1.1+1.7*vV),a); }',
    }))
    this.puntos.frustumCulled = false
  }
  soltar(p: T.Vector3, v: T.Vector3, color: number, tam: number, dura: number, grav = 0) {
    const k = this.i = (this.i + 1) % N, c = new T.Color(color)
    this.pos.set([p.x, p.y, p.z], k * 3); this.vel.set([v.x, v.y, v.z], k * 3); this.col.set([c.r, c.g, c.b], k * 3)
    this.tam[k] = tam; this.vida[k] = 1; this.dura[k] = dura; this.grav[k] = grav
    this.vivas = Math.max(this.vivas, 1)
  }
  rafaga(p: T.Vector3, n: number, fuerza: number, color: number, tam: number, dura: number, grav = -9) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, h = Math.random(); this.soltar(p, new T.Vector3(Math.cos(a) * fuerza * (1 - h * 0.5) * Math.random(), h * fuerza, Math.sin(a) * fuerza * (1 - h * 0.5) * Math.random()), color, tam * (0.5 + Math.random()), dura * (0.5 + Math.random() * 0.7), grav) } }
  avanzar(dt: number) {
    let n = 0
    for (let k = 0; k < N; k++) {
      if (this.vida[k] <= 0) continue
      this.vida[k] = Math.max(0, this.vida[k] - dt / this.dura[k])
      this.vel[k * 3 + 1] += this.grav[k] * dt
      for (let j = 0; j < 3; j++) this.pos[k * 3 + j] += this.vel[k * 3 + j] * dt
      if (this.pos[k * 3 + 1] < 0.04 && this.grav[k] < 0) { this.pos[k * 3 + 1] = 0.04; this.vel[k * 3 + 1] *= -0.35 }
      n++
    }
    this.vivas = n
    if (n) for (const a of ['position', 'color', 'tam', 'vida']) this.g.attributes[a].needsUpdate = true
  }
  dispose() { this.g.dispose(); (this.puntos.material as T.Material).dispose() }
}
/** Color del trazo, color del impacto, segundos de vuelo y disparos por ráfaga. */
export const ESTILO: Record<Proyectil, { trazo: number; impacto: number; vuelo: number; tiros: number; grueso: number }> = {
  bala: { trazo: 0xffd9a0, impacto: 0xffb45a, vuelo: 0.13, tiros: 3, grueso: 0.03 }, laser: { trazo: 0xff5a44, impacto: 0xff8a5a, vuelo: 0.05, tiros: 3, grueso: 0.028 }, plasma: { trazo: 0x7ad7ff, impacto: 0xa8e6ff, vuelo: 0.24, tiros: 1, grueso: 0.1 },
  fuego: { trazo: 0xff8a2a, impacto: 0xff6a1a, vuelo: 0.4, tiros: 1, grueso: 0 }, explosion: { trazo: 0xffe0a8, impacto: 0xff9a3c, vuelo: 0.45, tiros: 1, grueso: 0.07 }, psi: { trazo: 0xb99aff, impacto: 0xc9b2ff, vuelo: 0.3, tiros: 1, grueso: 0.07 },
}
