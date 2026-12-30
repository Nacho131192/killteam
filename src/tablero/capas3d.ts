import * as T from 'three'
import type { Estilo, Mascara, Primitiva } from '../motor/proyecciones'
import { CLARO } from '../motor/proyecciones'
import type { Punto } from '../motor/geometria'

export const COLOR: Record<Estilo, number> = { mov: 0xa9e87a, movmal: 0xff6a4c, alcance: 0x8fc7ea, tiro: 0xffc06a, bloqueo: 0xa7adb3, area: 0xff7a3d, rafaga: 0xffa63d, llama: 0xff7a1f, control: 0xf4e3b4, amenaza: 0xff5a5a, apoyo: 0x8fd0ff, rastro: 0xd8c690, regla: 0x9fe0ff, granada: 0xd6e6ee, ia: 0xd9a2ff, vida: 0xffffff }
const RELLENO: Partial<Record<Estilo, number>> = { control: 0.1, area: 0.42, rafaga: 0.4, mov: 0.62, movmal: 0.62, granada: 0.45 }

/** Los objetivos se ven siempre: cada capa se desvanece sobre ellos. */
const claro = 'uniform vec3 objs[8]; float claro(vec2 q){ float k=1.; for(int i=0;i<8;i++) if(objs[i].z>0.) k*=smoothstep(objs[i].z*.93,objs[i].z,distance(q,objs[i].xy)); return k; }'
/** Cinta plana con trazos y flujo animado. aL recorre la longitud en pulgadas y aW el ancho de -1 a 1. */
const vert = 'attribute float aL; attribute float aW; varying float vL; varying float vW; varying vec2 vQ; void main(){ vL=aL; vW=aW; vQ=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'
const frag = `uniform vec3 color; uniform float opaco; uniform float trazos; uniform float fluye; uniform float tiempo; varying float vL; varying float vW; varying vec2 vQ; ${claro}
void main(){ float a=opaco*smoothstep(1.,.55,abs(vW))*claro(vQ); if(trazos>.5) a*=smoothstep(.0,.08,abs(fract(vL/.62)-.5)-.17); if(fluye>.5){ float f=fract(vL/1.5-tiempo*1.3); a*=.5+1.1*smoothstep(.0,.6,f)*smoothstep(1.,.86,f);} if(a<.01) discard; gl_FragColor=vec4(color*1.25,a);
#include <colorspace_fragment>
}`
const fragDisco = `uniform vec3 color; uniform float opaco; uniform float tiempo; varying vec2 vUv; varying vec2 vQ; ${claro} void main(){ float r=length(vUv-.5)*2.; if(r>1.) discard; float a=opaco*(.32+.68*smoothstep(.55,1.,r))*claro(vQ); gl_FragColor=vec4(color,a);
#include <colorspace_fragment>
}`
const fragMascara = `uniform sampler2D mapa; uniform vec3 color; uniform vec3 color2; uniform float tiempo; uniform vec2 dim; varying vec2 vP; ${claro} void main(){ vec2 uv=(vP/.5+.5)/dim; float v=texture2D(mapa,uv).r; float uno=smoothstep(.38,.55,v*4.); float borde=uno*(1.-smoothstep(.55,.95,v*4.)); float dos=smoothstep(1.35,1.75,v*4.); vec2 g=abs(fract(vP)-.5); float rej=smoothstep(.47,.5,max(g.x,g.y)); vec3 c=mix(color,color2,dos); float a=uno*(.13+rej*.08)+borde*.5+dos*.24; a*=claro(vP-vec2(15.,11.)); if(a<.01) discard; gl_FragColor=vec4(c,a);
#include <colorspace_fragment>
}`
export const V3 = (p: Punto, y = 0) => new T.Vector3(p.x - 15, y, p.y - 11)

export class Capas3D {
  grupo = new T.Group()
  tiempo = { value: 0 }
  private objs = { value: Array.from({ length: 8 }, () => new T.Vector3()) }
  /** Posición de los objetivos que hay que dejar a la vista. */
  despejar(os: { x: number; y: number }[]) { this.objs.value.forEach((v, i) => (os[i] ? v.set(os[i].x - 15, os[i].y - 11, CLARO) : v.set(0, 0, 0))) }
  anima = false
  private mats: T.ShaderMaterial[] = []
  private cinta(pts: Punto[], ancho: number, e: Estilo, o: { trazos?: boolean; fluye?: boolean; cerrada?: boolean; y?: number; opaco?: number }) {
    const n = pts.length, pos: number[] = [], aL: number[] = [], aW: number[] = [], idx: number[] = []
    let l = 0
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d
      if (i) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
      for (const s of [-1, 1]) { pos.push(pts[i].x + nx * ancho * s - 15, o.y ?? 0.05, pts[i].y + ny * ancho * s - 11); aL.push(l); aW.push(s) }
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new T.Float32BufferAttribute(aL, 1)); g.setAttribute('aW', new T.Float32BufferAttribute(aW, 1)); g.setIndex(idx)
    const m = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: { objs: this.objs, color: { value: new T.Color(COLOR[e]) }, opaco: { value: o.opaco ?? 0.95 }, trazos: { value: o.trazos ? 1 : 0 }, fluye: { value: o.fluye ? 1 : 0 }, tiempo: this.tiempo } })
    this.mats.push(m)
    if (o.fluye) this.anima = true
    const k = new T.Mesh(g, m)
    k.renderOrder = 6
    this.grupo.add(k)
  }
  private disco(p: Punto, r: number, e: Estilo, opaco: number) {
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; varying vec2 vQ; void main(){ vUv=uv; vQ=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: fragDisco, transparent: true, depthWrite: false, uniforms: { objs: this.objs, color: { value: new T.Color(COLOR[e]) }, opaco: { value: opaco }, tiempo: this.tiempo } })
    this.mats.push(m)
    const k = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), m)
    k.position.copy(V3(p, 0.04)); k.renderOrder = 4
    this.grupo.add(k)
  }
  limpiar() {
    this.grupo.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); if (o.material instanceof T.MeshBasicMaterial) o.material.dispose() } })
    this.mats.forEach((m) => { m.uniforms.mapa?.value?.dispose?.(); m.dispose() })
    this.mats = []; this.grupo.clear(); this.anima = false
  }
  poner(ps: Primitiva[], mascara: Mascara | null) {
    this.limpiar()
    if (mascara) {
      // Nearest-neighbour no: el filtrado lineal suaviza el contorno de la zona alcanzable.
      const t = new T.DataTexture(Uint8Array.from(mascara.datos, (v) => v * 64), mascara.n, mascara.m, T.RedFormat)
      t.magFilter = t.minFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
      const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 vP; void main(){ vP=vec2(position.x+15.,position.z+11.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: fragMascara, transparent: true, depthWrite: false, uniforms: { objs: this.objs, mapa: { value: t }, color: { value: new T.Color(COLOR[mascara.e]) }, color2: { value: new T.Color(COLOR[mascara.e2 ?? mascara.e]) }, dim: { value: new T.Vector2(mascara.n, mascara.m) }, tiempo: this.tiempo } })
      this.mats.push(m)
      const k = new T.Mesh(new T.PlaneGeometry(30, 22).rotateX(-Math.PI / 2), m)
      k.position.y = 0.025; k.renderOrder = 2
      this.grupo.add(k)
    }
    for (const x of ps) {
      if (x.t === 'circulo') {
        if (x.relleno) this.disco(x, x.r, x.e, RELLENO[x.e] ?? 0.3)
        const n = Math.max(24, Math.ceil(x.r * 14))
        this.cinta(Array.from({ length: n + 1 }, (_, i) => ({ x: x.x + Math.cos((i / n) * 2 * Math.PI) * x.r, y: x.y + Math.sin((i / n) * 2 * Math.PI) * x.r })), x.e === 'control' ? 0.025 : 0.05, x.e, { trazos: x.trazos, opaco: x.e === 'control' ? 0.34 : 0.9 })
      } else if (x.t === 'linea' && x.pts.length > 1) {
        const an = x.ancho ?? 0.09, fin = x.pts[x.pts.length - 1], a = x.pts[x.pts.length - 2], d = Math.hypot(fin.x - a.x, fin.y - a.y) || 1, ux = (fin.x - a.x) / d, uy = (fin.y - a.y) / d
        const corto = x.flecha && d > 0.6 ? { x: fin.x - ux * 0.5, y: fin.y - uy * 0.5 } : fin
        this.cinta([...x.pts.slice(0, -1), corto], an, x.e, { trazos: x.trazos, fluye: x.fluye })
        if (x.flecha) {
          const g = new T.BufferGeometry(), q = [fin.x, fin.y, fin.x - ux * 0.62 - uy * 0.3, fin.y - uy * 0.62 + ux * 0.3, fin.x - ux * 0.62 + uy * 0.3, fin.y - uy * 0.62 - ux * 0.3]
          g.setAttribute('position', new T.Float32BufferAttribute([q[0] - 15, 0.06, q[1] - 11, q[2] - 15, 0.06, q[3] - 11, q[4] - 15, 0.06, q[5] - 11], 3))
          for (const n of ['aL', 'aW']) g.setAttribute(n, new T.Float32BufferAttribute([0, 0, 0], 1))
          const m = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: { objs: this.objs, color: { value: new T.Color(COLOR[x.e]) }, opaco: { value: 1 }, trazos: { value: 0 }, fluye: { value: 0 }, tiempo: this.tiempo } })
          this.mats.push(m)
          const k = new T.Mesh(g, m)
          k.renderOrder = 7
          this.grupo.add(k)
        }
      } else if (x.t === 'franja') {
        const d = Math.hypot(x.a.x - x.de.x, x.a.y - x.de.y) || 1, nx = -(x.a.y - x.de.y) / d, ny = (x.a.x - x.de.x) / d, g = new T.BufferGeometry()
        // Nace estrecha en la boca del arma y se abre hasta cubrir al blanco.
        const q = [[x.de, 0.16], [x.a, x.an]] as const
        g.setAttribute('position', new T.Float32BufferAttribute(q.flatMap(([p, w]) => [p.x + nx * w - 15, 0.045, p.y + ny * w - 11, p.x - nx * w - 15, 0.045, p.y - ny * w - 11]), 3))
        g.setAttribute('aL', new T.Float32BufferAttribute([0, 0, d, d], 1)); g.setAttribute('aW', new T.Float32BufferAttribute([-0.7, 0.7, -0.7, 0.7], 1)); g.setIndex([0, 1, 2, 1, 3, 2])
        const m = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: { objs: this.objs, color: { value: new T.Color(COLOR[x.e]) }, opaco: { value: 0.42 }, trazos: { value: 0 }, fluye: { value: 1 }, tiempo: this.tiempo } })
        this.mats.push(m)
        this.anima = true
        const k = new T.Mesh(g, m)
        k.renderOrder = 5
        this.grupo.add(k)
      } else if (x.t === 'cruz') for (const s of [1, -1]) this.cinta([{ x: x.x - 0.24, y: x.y - 0.24 * s }, { x: x.x + 0.24, y: x.y + 0.24 * s }], 0.06, x.e, { y: 0.08 })
    }
  }
}
