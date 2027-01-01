/**
 * Miniaturas esculpidas en Blender. Cada agente tiene su GLB con tres niveles de detalle (Draco) y, los héroes y las piezas
 * grandes, mapas horneados (KTX2). Solo se descargan las de los dos comandos que juegan.
 */
import * as T from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { temaDe } from '../ui/emblemas'
import type { Nivel3D } from './perfiles'

interface Pintura { placa: string; tela: string; luz: string; piel: string; pelo: string; carne: string; cuero: string; metal: string; oro: string }
interface FichaMini { /** Altura de los ojos sobre la peana, en pulgadas */ ojo: number; alto: number; clase: 'tropa' | 'heroe' | 'grande'; mapas?: 1; cabeza: string; oficio: string; peana: number; tris: number[] }
interface Indice { equipos: Record<string, { familia: string; pintura: Pintura; agentes: Record<string, FichaMini> }> }
export interface Molde { niveles: T.BufferGeometry[]; ficha: FichaMini; pintura: Pintura; normal: T.Texture | null; orm: T.Texture | null }
/** Lo que hace falta saber de un agente para buscarle figura. */
export interface Buscado { equipo: string; agente: string; familia: string; cabeza: string; oficio: string; peana: number }

const RUTA = './miniaturas/'
/** Un punto por encima de su talla, para que se lean con la mesa entera a la vista. La cámara de punto de vista lo tiene en cuenta. */
export const ESCALA_MESA = 1.12
let indice: Promise<Indice | null> | null = null
const leerIndice = () => (indice ??= fetch(`${RUTA}indice.json`).then((r) => (r.ok ? (r.json() as Promise<Indice>) : null)).catch(() => null).then((x) => { if (!x) indice = null; return x }))

/** Los equipos importados no tienen escultura propia: se les presta la más parecida de su linaje y oficio. */
function parecido(x: Indice, b: Buscado): [string, string] | null {
  if (x.equipos[b.equipo]?.agentes[b.agente]) return [b.equipo, b.agente]
  let mejor: [string, string] | null = null, nota = -1
  for (const [eq, e] of Object.entries(x.equipos)) for (const [ag, a] of Object.entries(e.agentes)) {
    const n = (eq === b.equipo ? 8 : 0) + (e.familia === b.familia ? 4 : 0) + (a.oficio === b.oficio ? 3 : 0) + (a.cabeza === b.cabeza ? 2 : 0) - Math.abs(a.peana - b.peana) * 0.25
    if (n > nota) { nota = n; mejor = [eq, ag] }
  }
  return mejor
}

/** Cargador de una escena. Los descodificadores van con la web, no dependen de otros servidores. */
export class Forja {
  private draco = new DRACOLoader().setDecoderPath('./descodifica/draco/')
  private gltf = new GLTFLoader().setDRACOLoader(this.draco)
  private ktx: KTX2Loader | null = null
  private moldes = new Map<string, Promise<Molde | null>>()
  private vivo = true
  constructor(private r: T.WebGLRenderer, private nivel: Nivel3D) { this.draco.setWorkerLimit(nivel === 'baja' ? 1 : 3) }
  async molde(b: Buscado): Promise<Molde | null> {
    const x = await leerIndice(), q = x && parecido(x, b)
    if (!x || !q || !this.vivo) return null
    const k = q.join('/')
    let m = this.moldes.get(k)
    if (!m) this.moldes.set(k, (m = this.cargar(x, q).catch(() => null)))
    return m
  }
  /** Piezas focales de la nave. Usan el mismo material, con pintura de piedra y bronce. */
  async focal(nombre: string, alto: number, pintura: Pintura): Promise<Molde | null> {
    try { const niveles = await this.niveles(`${RUTA}escenario/${nombre}.glb`); if (!this.vivo) { niveles.forEach((n) => n.dispose()); return null } return { niveles, pintura, normal: null, orm: null, ficha: { ojo: alto, alto, clase: 'grande', cabeza: '', oficio: '', peana: 0, tris: [] } } } catch { return null }
  }
  private async niveles(url: string) {
    const g = await this.gltf.loadAsync(url), niveles: T.BufferGeometry[] = []
    g.scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const b = o.geometry as T.BufferGeometry
      // El color del vértice no es un color: guarda material, luz ambiente y desgaste.
      b.setAttribute('aMini', b.attributes.color); b.deleteAttribute('color')
      niveles[Number(o.name.slice(3)) || 0] = b; (o.material as T.Material).dispose()
    })
    return niveles
  }
  private async cargar(x: Indice, [eq, ag]: [string, string]): Promise<Molde> {
    const e = x.equipos[eq], ficha = e.agentes[ag], niveles = await this.niveles(`${RUTA}${eq}/${ag}.glb`)
    let normal: T.Texture | null = null, orm: T.Texture | null = null
    if (ficha.mapas && this.nivel !== 'baja') {
      // 2K en Ultra, 1K en Alta y 512 en Media. La oclusión va a la mitad.
      const l = this.nivel === 'ultra' ? 2048 : this.nivel === 'alta' ? 1024 : 512
      this.ktx ??= new KTX2Loader().setTranscoderPath('./descodifica/basis/').detectSupport(this.r).setWorkerLimit(2)
      ;[normal, orm] = await Promise.all(['n', 'o'].map((n) => this.ktx!.loadAsync(`${RUTA}${eq}/${ag}-${n}${l}.ktx2`).catch(() => null)))
      for (const t of [normal, orm]) if (t) { t.colorSpace = T.NoColorSpace; t.anisotropy = 4 }
      if (!normal || !orm) { normal?.dispose(); orm?.dispose(); normal = orm = null }
    }
    if (!this.vivo) { niveles.forEach((n) => n.dispose()); normal?.dispose(); orm?.dispose() }
    return { niveles, ficha: { ...ficha, ojo: ficha.ojo * ESCALA_MESA, alto: ficha.alto * ESCALA_MESA }, pintura: e.pintura, normal, orm }
  }
  dispose() {
    this.vivo = false
    for (const m of this.moldes.values()) void m.then((x) => { x?.niveles.forEach((n) => n.dispose()); x?.normal?.dispose(); x?.orm?.dispose() })
    this.draco.dispose(); this.ktx?.dispose()
  }
}

/** Rugosidad, metal y luz propia de cada ranura. El orden es el de `taller.py`. */
const FISICA: [number, number, number][] = [[0.42, 0.32, 0], [0.4, 0.36, 0], [0.38, 0.86, 0], [0.32, 0.92, 0], [0.92, 0, 0], [0.88, 0, 0], [0.66, 0.02, 0], [0.58, 0, 0], [0.62, 0, 0], [0.6, 0.12, 0], [0.3, 0, 1], [0.84, 0, 0], [0.4, 0, 0], [0.24, 0.96, 0], [0.9, 0, 0], [0.08, 0.1, 0.12]]
export interface Mandos { uPose: { value: T.Vector4 }; uGolpe: { value: number }; uApaga: { value: number }; uBorde: { value: T.Color } }
export type MatMini = T.MeshStandardMaterial & { userData: { mandos: Mandos; pintar(familia: string): void } }

/**
 * Pintura de exposición en un solo material: color por ranura, sombras en los huecos, filo aclarado en los cantos, polvo en
 * los pies y la respiración y el gesto de la figura, todo sin esqueleto.
 */
export function pintarMini(m: Molde, familia: string, ruido: T.Texture, tiempo: { value: number }, o: { rico: boolean; brillo: boolean; fase: number; polvo: number; /** Talla de piedra: sin metal en la pintura, sin gesto y sin reborde */ piedra?: boolean }): MatMini {
  const col = Array.from({ length: 16 }, () => new T.Color()), fis = FISICA.map((f, i) => new T.Vector3(...(o.piedra && (i === 0 || i === 8) ? ([0.92, 0, 0] as const) : f))), uso = m.normal && m.orm
  const mandos: Mandos = { uPose: { value: new T.Vector4(0, 0, o.fase, o.piedra ? 0 : 1) }, uGolpe: { value: 0 }, uApaga: { value: 0 }, uBorde: { value: new T.Color() } }
  const k = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }) as MatMini
  if (uso) { k.normalMap = m.normal; k.normalScale.set(0.9, -0.9) }
  const u = { ...mandos, uCol: { value: col }, uFis: { value: fis }, uRuido: { value: ruido }, uOrm: { value: m.orm }, uAlto: { value: o.piedra ? m.ficha.alto : m.ficha.alto / ESCALA_MESA }, uT: tiempo, uPolvo: { value: new T.Color(o.polvo) }, uLuz: { value: o.brillo ? 3.4 : 1.25 }, uClaro: { value: o.piedra ? 1 : 1.5 } }
  k.userData.mandos = mandos
  k.userData.pintar = (f: string) => {
    const t = temaDe(f), p = m.pintura
    // El comando conserva su pintura; hombreras, telas de gala, franjas y reborde llevan el tono del bando.
    ;[p.placa, t.acento, p.metal, p.oro, p.tela, f === 'acero' ? t.fondo : t.fondo, p.cuero, p.piel, '#d9ccab', '#17191d', p.luz, '#d9cba6', p.carne, '#c3ccd4', p.pelo, '#a9cfdc'].forEach((c, i) => col[i].set(c))
    if (f === 'acero') col[0].lerp(new T.Color(0x56707f), 0.5)
    if (o.piedra) col[8].set(p.carne); else mandos.uBorde.value.set(t.vivo)
  }
  k.userData.pintar(familia)
  k.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aMini; varying vec3 vMini; varying vec3 vObj; varying vec3 vNob; uniform vec4 uPose; uniform float uAlto; uniform float uT;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
 float hM=smoothstep(.3,.95,position.y/uAlto), aM=uPose.x*hM, bM=uPose.y*hM; vNob=objectNormal;
 objectNormal.yz=mat2(cos(aM),sin(aM),-sin(aM),cos(aM))*objectNormal.yz; objectNormal.xy=mat2(cos(bM),sin(bM),-sin(bM),cos(bM))*objectNormal.xy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 vMini=aMini; vObj=position; { float c=uAlto*.44, r=sin(uT*1.7+uPose.z)*uPose.w; transformed.y+=r*.0055*uAlto*hM; transformed.xz*=1.+r*.006*hM*(1.-smoothstep(.72,.8,position.y/uAlto));
 vec2 q=vec2(transformed.y-c,transformed.z); q=mat2(cos(aM),sin(aM),-sin(aM),cos(aM))*q; transformed.y=mix(transformed.y,q.x+c,step(.0001,abs(aM))); transformed.z=mix(transformed.z,q.y,step(.0001,abs(aM)));
 vec2 w=vec2(transformed.x,transformed.y-c); w=mat2(cos(bM),sin(bM),-sin(bM),cos(bM))*w; transformed.x=mix(transformed.x,w.x,step(.0001,abs(bM))); transformed.y=mix(transformed.y,w.y+c,step(.0001,abs(bM))); }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMini; varying vec3 vObj; varying vec3 vNob; uniform vec3 uCol[16]; uniform vec3 uFis[16]; uniform sampler2D uRuido; uniform sampler2D uOrm; uniform float uGolpe; uniform float uApaga; uniform vec3 uBorde; uniform vec3 uPolvo; uniform float uLuz; uniform float uAlto; uniform float uClaro;
int kM; vec3 fM; float oM, gM, cM, pM;`)
      .replace('#include <color_fragment>', `
 { kM=int(vMini.x*15.+.5); fM=uFis[kM]; vec3 a=abs(vNob); vec2 q=a.y>max(a.x,a.z)?vObj.xz:a.x>a.z?vObj.zy:vObj.xy;
   vec4 r1=texture2D(uRuido,q*.55+float(kM)*.13), r2=texture2D(uRuido,q*2.3+.31);
   oM=vMini.y; ${uso ? 'vec3 tM=texture2D(uOrm,vNormalMapUv).rgb; oM=min(oM,mix(1.,tM.r,.85)); gM=tM.g;' : 'gM=r2.g;'}
   float metal=step(.2,fM.y); cM=vMini.z*smoothstep(.2,.55,r1.g*.5+r2.g*.5);
   vec3 c=uCol[kM]*uClaro; c*=.9+r1.r*.16+r2.g*.1;
   c*=mix(mix(vec3(.36,.31,.34),vec3(.55,.49,.52),step(fM.y,.2)),vec3(1.),smoothstep(.08,.66,oM));
   vec3 filo=metal>.5?mix(c*1.35+.05,vec3(.62,.63,.64),.45*smoothstep(.5,.72,r2.b)):c*1.3+.035; c=mix(c,filo,cM*.8);
   float chorro=metal*smoothstep(.62,.8,r1.r*.6+r2.r*.3+.08)*(1.-cM)*.4; c=mix(c,c*vec3(.52,.4,.33),chorro);
   pM=(1.-smoothstep(.02,uAlto*.24,vObj.y+(r1.g-.5)*.3))*(.45+r2.g*.5); c=mix(c,uPolvo*(.7+r2.r*.5),pM*.5*(1.-fM.z));
   c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*.42,uApaga*.85);
   diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(fM.x+(gM-.5)*.3-cM*.1+pM*.35,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(fM.y*(1.-pM*.7),0.,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 ${o.rico ? '{ float al=(gM*.55-cM*.3)*.02; vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px); float dt=dot(px,r1); normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(al)*r1+dFdy(al)*r2)); }' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 { float pul=.86+.14*sin(vObj.y*9.); totalEmissiveRadiance+=uCol[kM]*fM.z*uLuz*pul*(1.-uApaga*.8); float f=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.2); totalEmissiveRadiance+=uBorde*f*.24*oM*(1.-uApaga); totalEmissiveRadiance+=diffuseColor.rgb*(uClaro-1.)*.26*oM*(1.-uApaga*.7); totalEmissiveRadiance+=vec3(1.,.16,.05)*uGolpe*(.35+f); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float s=mix(.5,1.,oM); reflectedLight.indirectDiffuse*=s; reflectedLight.indirectSpecular*=s*s; }')
  }
  k.customProgramCacheKey = () => `hyc-mini-${uso ? 1 : 0}${o.rico ? 1 : 0}`
  return k
}
/** Nivel de detalle según lo que ocupa la figura en pantalla, en puntos. */
export const nivelDe = (puntos: number, nivel: Nivel3D) => { const [a, b] = { ultra: [150, 62], alta: [230, 84], media: [420, 110], baja: [9999, 300] }[nivel]; return puntos > a ? 0 : puntos > b ? 1 : 2 }
