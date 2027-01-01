import * as T from 'three'
import type { Perfil } from './perfiles'

/** Ruido repetible en cuatro canales: manchas grandes, grano medio, arañazos y picadura fina. */
export function texturaRuido(lado = 256): T.DataTexture {
  const datos = new Uint8Array(lado * lado * 4)
  const capa = (celdas: number, octavas: number, semilla: number, cresta: boolean) => {
    const out = new Float32Array(lado * lado)
    let amp = 1, tot = 0, h = semilla >>> 0
    const r = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296)
    for (let o = 0; o < octavas; o++) {
      const n = celdas << o, g = Float32Array.from({ length: n * n }, r)
      for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
        const fx = (x / lado) * n, fy = (y / lado) * n, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
        const p = g[(j % n) * n + (i % n)], q = g[(j % n) * n + ((i + 1) % n)], s = g[((j + 1) % n) * n + (i % n)], t = g[((j + 1) % n) * n + ((i + 1) % n)]
        const k = p + (q - p) * a + (s - p) * b + (p - q - s + t) * a * b
        out[y * lado + x] += amp * (cresta ? 1 - Math.abs(k * 2 - 1) : k)
      }
      tot += amp; amp *= 0.5
    }
    let min = 9, max = -9
    for (const v of out) { min = Math.min(min, v); max = Math.max(max, v) }
    void tot
    return out.map((v) => (v - min) / (max - min))
  }
  const cs = [capa(4, 5, 11, false), capa(16, 4, 23, false), capa(8, 4, 37, true), capa(64, 2, 53, false)]
  for (let i = 0; i < lado * lado; i++) for (let c = 0; c < 4; c++) datos[i * 4 + c] = cs[c][i] * 255
  const t = new T.DataTexture(datos, lado, lado, T.RGBAFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}

export interface Vejez {
  /** Ancho en pulgadas del canto gastado */
  filo: number
  /** Color que asoma en los cantos */
  desnudo: number
  /** De 0 a 1 */
  oxido: number
  polvo: number
  hollin: number
  /** El canto gastado brilla como metal pulido (chapa) o es piedra descascarillada */
  metal: boolean
}
const PARS_V = 'attribute vec4 aCara; attribute float aOc; varying vec4 vCara; varying float vOc; varying vec3 vMun; varying vec3 vNmu;'
const CUERPO_V = '\n vCara=aCara; vOc=aOc; vMun=(modelMatrix*vec4(transformed,1.)).xyz; vNmu=mat3(modelMatrix)*objectNormal;'
const PARS_F = 'varying vec4 vCara; varying float vOc; varying vec3 vMun; varying vec3 vNmu; uniform sampler2D uRuido; uniform vec3 uDesnudo; uniform vec4 uVejez; uniform float uFilo; float eOx, eFilo, ePolvo, eGrano;'
/**
 * Envejece un material: canto pulido o descascarillado, óxido que chorrea, polvo en lo horizontal y hollín
 * junto al suelo. Se calcula en coordenadas del mundo, así que dos piezas iguales nunca se ven iguales.
 */
export function envejecer(m: T.MeshStandardMaterial, ruido: T.Texture, v: Vejez): T.MeshStandardMaterial {
  const u = { uRuido: { value: ruido }, uDesnudo: { value: new T.Color(v.desnudo) }, uVejez: { value: new T.Vector4(v.oxido, v.polvo, v.hollin, v.metal ? 1 : 0) }, uFilo: { value: v.filo } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS_V}`).replace('#include <begin_vertex>', `#include <begin_vertex>${CUERPO_V}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS_F}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n=normalize(vNmu), a=abs(n); vec2 q=a.y>max(a.x,a.z)?vMun.xz:a.x>a.z?vMun.zy:vMun.xy;
        vec4 r1=texture2D(uRuido,q*.083+.13), r2=texture2D(uRuido,q*.47+.37), r3=texture2D(uRuido,vec2(q.x*.72,q.y*.085)+.61);
        float lado=1.-smoothstep(.55,.85,a.y), d=min(vCara.z-abs(vCara.x),vCara.w-abs(vCara.y));
        eGrano=r2.g;
        eFilo=(1.-smoothstep(0.,uFilo,d+(r2.r-.42)*uFilo*1.9))*smoothstep(.18,.5,r1.g*.5+r2.g*.5);
        eOx=uVejez.x>0.?smoothstep(.62,.78,r1.r*.62+r2.r*.2+r3.r*lado*.3-.12+uVejez.x*.3)*(1.-eFilo*.7):0.;
        ePolvo=uVejez.y*smoothstep(.55,.9,n.y)*smoothstep(.3,.72,r1.r*.7+r2.g*.4);
        float bajo=(1.-smoothstep(0.,.75+r1.g*.6,vMun.y))*uVejez.z, chorro=lado*smoothstep(.5,.85,r3.g)*.34*uVejez.z;
        vec3 c=diffuseColor.rgb*(.8+r2.g*.4);
        c=mix(c,mix(vec3(.105,.036,.014),vec3(.33,.12,.035),r2.g)*(.7+r2.a*.6),eOx*.92);
        c*=1.-min(.8,bajo*.62+chorro);
        c=mix(c,uDesnudo*(.75+r2.b*.45),eFilo*(uVejez.w>.5?.86:.62));
        c=mix(c,vec3(.2,.175,.145),ePolvo*.62);
        diffuseColor.rgb=c*mix(1.,vOc,.55); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+(eGrano-.5)*.3,.08,1.); roughnessFactor=mix(roughnessFactor,.94,max(eOx,ePolvo)); roughnessFactor=mix(roughnessFactor,uVejez.w>.5?.27:.8,eFilo*.9);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,.04,max(eOx*.95,ePolvo)); if(uVejez.w>.5) metalnessFactor=mix(metalnessFactor,.96,eFilo);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float al=(eGrano*.5+eOx*.6-eFilo*.5)*.05; vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px); float dt=dot(px,r1); normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(al)*r1+dFdy(al)*r2)); }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=vOc; reflectedLight.indirectSpecular*=vOc*vOc;')
  }
  m.customProgramCacheKey = () => 'hyc-vejez'
  return m
}

export interface Materiales {
  piedra: T.MeshStandardMaterial; talla: T.MeshStandardMaterial; metal: T.MeshStandardMaterial; oscuro: T.MeshStandardMaterial; oxido: T.MeshStandardMaterial; pintura: T.MeshStandardMaterial; laton: T.MeshStandardMaterial; saco: T.MeshStandardMaterial; goma: T.MeshStandardMaterial
  charco: T.MeshStandardMaterial; cristal: T.MeshPhysicalMaterial; brasa: T.MeshBasicMaterial; lumen: T.MeshBasicMaterial; frio: T.MeshBasicMaterial; sombra: T.MeshBasicMaterial
}
export const CLAVES_VEJEZ = ['piedra', 'talla', 'metal', 'oscuro', 'oxido', 'pintura', 'laton', 'saco', 'goma'] as const

export function crearMateriales(cargador: T.TextureLoader, f: Perfil, ruido: T.Texture): Materiales {
  const tex = (n: string, color: boolean, rep: number) => { const t = cargador.load(`./arte/${n}.webp`); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = f.aniso; if (color) t.colorSpace = T.SRGBColorSpace; return t }
  const juego = (n: string, rep: number) => ({ map: tex(`t-${n}`, true, rep), normalMap: tex(`n-${n}`, false, rep), ...(f.envejece ? { roughnessMap: tex(`o-${n}`, false, rep) } : {}) })
  const sillar = juego('sillar', 0.3), chapa = juego('chapa', 0.36)
  const m = (base: object, color: number, roughness: number, metalness: number, v: Vejez) => { const k = new T.MeshStandardMaterial({ ...base, color, roughness, metalness }); return f.envejece ? envejecer(k, ruido, v) : k }
  // Un resplandor de verdad supera el blanco: así lo recoge el filtro de luz del postprocesado.
  const luz = (color: number, k: number) => { const c = new T.Color(color).multiplyScalar(f.post ? k : 1); return new T.MeshBasicMaterial({ color: c }) }
  // La mancha de contacto se funde hacia fuera con un degradado propio.
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d')!, d = x.createRadialGradient(64, 64, 6, 64, 64, 64); d.addColorStop(0, '#000000f2'); d.addColorStop(0.5, '#000000b0'); d.addColorStop(0.78, '#00000040'); d.addColorStop(1, '#00000000'); x.fillStyle = d; x.fillRect(0, 0, 128, 128)
  return {
    piedra: m(sillar, 0xe2dacb, 1, 0, { filo: 0.075, desnudo: 0x9b907e, oxido: 0, polvo: 0.75, hollin: 0.85, metal: false }),
    talla: m({ normalMap: sillar.normalMap, normalScale: new T.Vector2(0.35, 0.35) }, 0x8d8474, 0.86, 0, { filo: 0.07, desnudo: 0xa89c88, oxido: 0, polvo: 0.7, hollin: 0.8, metal: false }),
    metal: m(chapa, 0xaab2bc, 1, f.envejece ? 0.75 : 0.4, { filo: 0.05, desnudo: 0xb9bec4, oxido: 0.34, polvo: 0.5, hollin: 0.7, metal: true }),
    oscuro: m(chapa, 0x6d747c, 1, f.envejece ? 0.78 : 0.45, { filo: 0.038, desnudo: 0xa5abb2, oxido: 0.2, polvo: 0.4, hollin: 0.6, metal: true }),
    oxido: m(chapa, 0xb98a68, 1, f.envejece ? 0.5 : 0.25, { filo: 0.045, desnudo: 0xa79c90, oxido: 0.72, polvo: 0.45, hollin: 0.7, metal: true }),
    pintura: m(chapa, 0x7d2f22, 0.9, f.envejece ? 0.25 : 0.1, { filo: 0.06, desnudo: 0xaeb2b6, oxido: 0.36, polvo: 0.5, hollin: 0.75, metal: true }),
    laton: m({}, 0x94703a, 0.46, 0.85, { filo: 0.02, desnudo: 0xc9a15a, oxido: 0, polvo: 0.25, hollin: 0.5, metal: true }),
    saco: m({ normalMap: sillar.normalMap, normalScale: new T.Vector2(0.5, 0.5) }, 0x7a6a4c, 0.97, 0, { filo: 0.001, desnudo: 0x8a7a5c, oxido: 0, polvo: 0.6, hollin: 0.9, metal: false }),
    goma: m({}, 0x15171a, 0.7, 0.05, { filo: 0.001, desnudo: 0x222222, oxido: 0, polvo: 0.5, hollin: 0.4, metal: false }),
    charco: new T.MeshStandardMaterial({ color: 0x2a2723, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    cristal: new T.MeshPhysicalMaterial(f.refracta ? { color: 0xffffff, roughness: 0.08, metalness: 0, transmission: 1, thickness: 0.6, ior: 1.5, dispersion: 1.5, attenuationDistance: 1.2, attenuationColor: new T.Color(0xfff0d0), clearcoat: 1 } : { color: 0xd8e4ea, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.4, clearcoat: f.post ? 1 : 0 }),
    brasa: luz(0xff7a22, 3.2), lumen: luz(0xffc878, 3.4), frio: luz(0x9fd8ff, 2.6),
    sombra: new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }),
  }
}
