import * as T from 'three'
import type { Materiales } from './materiales3d'
import type { Perfil } from './perfiles'
import { ojiva } from './terreno3d'
import { caja, en, Taller } from './taller3d'

/** Luz de cada escenario: la nave fría, la fundición al rojo y la trinchera bajo un cielo sucio. */
export interface Ambiente { sol: number; fuerza: number; cielo: number; tierra: number; relleno: number; bruma: number; ventana: number; calor: number; haz: number; exposicion: number }
export const AMBIENTES: Record<string, Ambiente> = {
  losa: { sol: 0xffe9cc, fuerza: 3, cielo: 0x8fb0dc, tierra: 0x3a2c20, relleno: 0.62, bruma: 0x0b0e13, ventana: 0xa9c8ff, calor: 0xff9a4a, haz: 0xffe2b8, exposicion: 1.12 },
  placa: { sol: 0xffe2c0, fuerza: 2.7, cielo: 0x86a8d4, tierra: 0x3c2a22, relleno: 0.8, bruma: 0x0c0d11, ventana: 0x9cc0f0, calor: 0xff6a22, haz: 0xffb878, exposicion: 1.14 },
  lodo: { sol: 0xf2eedd, fuerza: 2.9, cielo: 0xb0bca8, tierra: 0x33301c, relleno: 0.74, bruma: 0x0e110d, ventana: 0xd2dcc0, calor: 0xffa050, haz: 0xe6e8c8, exposicion: 1.1 },
}
export const ambienteDe = (suelo: string) => AMBIENTES[suelo] ?? AMBIENTES.losa
export const RUMBO_SOL = new T.Vector3(-13, 19, -10)

/**
 * Estudio HDR: una nave con ventanales, claraboyas y hornos cuyas luces pasan de sobra del blanco.
 * Se convierte en mapa de entorno (PMREM), y es lo que reflejan metales, charcos, barniz y cristales.
 */
export function crearHDRI(r: T.WebGLRenderer, a: Ambiente): T.WebGLRenderTarget {
  const e = new T.Scene(), basura: { dispose(): void }[] = []
  const luz = (c: number, k: number) => { const m = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }); basura.push(m); return m }
  const pon = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, ry = 0, rx = 0) => { const k = new T.Mesh(g, m); k.position.set(x, y, z); k.rotation.set(rx, ry, 0); e.add(k); basura.push(g) }
  pon(new T.BoxGeometry(40, 24, 40), luz(a.bruma, 1.6), 0, 8, 0)
  pon(new T.PlaneGeometry(40, 40), luz(a.tierra, 0.35), 0, -3.5, 0, 0, -Math.PI / 2)
  const vidriera = new T.ShapeGeometry(new T.Shape(ojiva(3.2, 6)), 8)
  // Muro del sol: ventanales altos. El opuesto recibe su eco frío, más apagado.
  for (let i = -2; i <= 2; i++) { pon(vidriera, luz(a.sol, 13), -19, 3.5, i * 6.4, Math.PI / 2); pon(vidriera, luz(a.sol, 9), i * 6.4, 3.5, -19); pon(vidriera, luz(a.ventana, 2.6), 19, 4, i * 6.4, -Math.PI / 2); pon(vidriera, luz(a.ventana, 1.8), i * 6.4, 4, 19, Math.PI) }
  for (let i = -2; i <= 2; i++) pon(new T.PlaneGeometry(1.1, 26), luz(a.cielo, 5.5), i * 6, 19.5, 0, 0, Math.PI / 2)
  // Hornos bajos: el reflejo cálido que recorre los cantos.
  for (const [x, z] of [[-12, 18.6], [12, 18.6], [18.6, -12], [18.6, 12]]) pon(new T.PlaneGeometry(4, 1.8), luz(a.calor, 10), x, -1, z, Math.abs(x) > 18 ? -Math.PI / 2 : Math.PI)
  const negro = luz(0x050506, 1)
  for (let i = -3; i <= 2; i++) { const g = new T.BoxGeometry(1, 20, 1); pon(g, negro, -18, 8, i * 6.4 + 3.2); pon(g, negro, i * 6.4 + 3.2, 8, -18) }
  const pm = new T.PMREMGenerator(r), t = pm.fromScene(e, 0.015, 0.1, 60)
  pm.dispose(); basura.forEach((x) => x.dispose())
  return t
}

const LLAMA_F = `uniform sampler2D ruido; uniform float t; varying vec2 vUv; varying float vS;
void main(){ vec2 u=vUv; float n=texture2D(ruido,vec2(u.x*.35+vS,u.y*.32-t*.55+vS)).r, m=texture2D(ruido,vec2(u.x*.8-vS,u.y*.5-t*.95)).g;
  float x=(u.x-.5)*2.+(n-.5)*1.15*u.y; float an=mix(.62,.05,pow(u.y,.75)); float d=1.-smoothstep(an*.35,an,abs(x)); d*=smoothstep(0.,.1,u.y)*(1.-smoothstep(.45,.98,u.y+(m-.5)*.75));
  float k=d*(.55+m*.8); if(k<.02) discard; vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.55,.12),smoothstep(.2,.62,k)); c=mix(c,vec3(1.,.9,.6),smoothstep(.62,1.05,k)); gl_FragColor=vec4(c*2.3*k,1.); }`
/** Llama en vuelta hacia la cámara. Comparte reloj con toda la escena. */
export function crearLlamas(sitios: T.Vector3[], alto: number, ruido: T.Texture, t: { value: number }): T.InstancedMesh {
  const g = new T.PlaneGeometry(alto * 0.8, alto).translate(0, alto / 2, 0), m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { ruido: { value: ruido }, t },
    vertexShader: 'varying vec2 vUv; varying float vS; void main(){ vUv=uv; vec4 c=instanceMatrix*vec4(0.,0.,0.,1.); vS=fract(c.x*.37+c.z*.71); vec3 w=(modelMatrix*c).xyz, d=cameraPosition-w; vec3 r=normalize(vec3(d.z,0.,-d.x)); vec3 up=normalize(vec3(0.,1.,0.)+normalize(vec3(d.x,0.,d.z))*-.35); gl_Position=projectionMatrix*viewMatrix*vec4(w+r*position.x+up*position.y,1.); }', fragmentShader: LLAMA_F })
  const k = new T.InstancedMesh(g, m, sitios.length)
  sitios.forEach((p, i) => k.setMatrixAt(i, new T.Matrix4().makeTranslation(p)))
  k.frustumCulled = false; k.renderOrder = 8
  return k
}

/** Haz de claraboya: se ve de lado y se deshace al mirarlo de frente, como el polvo real. */
function haz(pie: T.Vector3, radio: number, color: number, ruido: T.Texture, t: { value: number }): T.Mesh {
  const l = 20, g = new T.CylinderGeometry(radio * 0.72, radio, l, 28, 1, true).translate(0, l / 2, 0)
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { color: { value: new T.Color(color) }, ruido: { value: ruido }, t },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float h; varying vec3 vP; void main(){ h=uv.y; vN=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); vV=-p.xyz; vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 color; uniform sampler2D ruido; uniform float t; varying vec3 vN; varying vec3 vV; varying float h; varying vec3 vP; void main(){ float f=pow(clamp(abs(dot(normalize(vN+1e-5),normalize(vV))),0.,1.),2.4); float n=texture2D(ruido,vP.xz*.045+vec2(t*.006,vP.y*.03-t*.01)).r; float a=f*smoothstep(0.,.05,h)*(1.-smoothstep(.25,.9,h))*(.35+n)*.075; gl_FragColor=vec4(color*a,1.); }' })
  const k = new T.Mesh(g, m)
  k.position.copy(pie); k.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), RUMBO_SOL.clone().normalize()); k.renderOrder = 9
  return k
}

export interface Nave { grupo: T.Group; /** Lados con su normal hacia fuera, para esconder el que tape la vista */ lados: { g: T.Object3D; eje: 'x' | 'z'; s: number }[]; atmosfera: T.Group; vestir(a: Ambiente): void; dispose(): void }
/** Todo lo que rodea a la mesa: solado, columnas, ventanales, luz arrojada, niebla baja y motas. */
export function crearNave(f: Perfil, mats: Materiales, ruido: T.Texture, t: { value: number }): Nave {
  const grupo = new T.Group(), atmosfera = new T.Group(), lados: Nave['lados'] = [], propios: { dispose(): void }[] = []
  const suyo = <X extends { dispose(): void }>(x: X) => { propios.push(x); return x }
  const Y = -3.4
  const solado = mats.piedra.clone(); solado.color.set(0x5b5750); solado.onBeforeCompile = mats.piedra.onBeforeCompile; solado.customProgramCacheKey = mats.piedra.customProgramCacheKey; suyo(solado)
  const gs = suyo(caja(170, 1, 150, 0.02)), uv = gs.attributes.uv ?? new T.BufferAttribute(new Float32Array(gs.attributes.position.count * 2), 2), p = gs.attributes.position
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.42, p.getZ(i) * 0.42)
  gs.setAttribute('uv', uv)
  const suelo = new T.Mesh(gs, solado); suelo.position.y = Y - 0.5; suelo.receiveShadow = true
  grupo.add(suelo)
  const vidrio = suyo(new T.MeshBasicMaterial({ color: 0xffffff, fog: false })), claros = suyo(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.34 }))
  if (f.nave) {
    // Vidriera arrojada sobre el suelo: difusa, con su parteluz.
    const c = document.createElement('canvas'); c.width = 256; c.height = 512
    const x = c.getContext('2d')!; x.shadowColor = '#fff'; x.shadowBlur = 16; x.fillStyle = '#ffffffc0'
    for (const q of [70, 186]) { x.beginPath(); ojiva(84, 250, 0, 9).forEach((v, i) => x[i ? 'lineTo' : 'moveTo'](q + v.x, 480 - v.y)); x.fill() }
    x.globalCompositeOperation = 'destination-out'; x.shadowBlur = 5; for (let i = 0; i < 7; i++) x.fillRect(0, 110 + i * 56, 256, 7)
    claros.map = suyo(new T.CanvasTexture(c))
    const gl = suyo(new T.PlaneGeometry(9, 21).rotateX(-Math.PI / 2))
    for (const [q, z, g] of [[-31, 12, 0.7], [-27, -23, 0.7], [-3, -27, 0.7], [27, -21, 0.7], [31, 13, 0.7], [5, 26, 0.7]]) { const k = new T.Mesh(gl, claros); k.position.set(q, Y + 0.03, z); k.rotation.y = g; atmosfera.add(k) }
    const vent = suyo(new T.ShapeGeometry(new T.Shape(ojiva(5, 13)), 8))
    for (const [eje, s, largo] of [['z', -1, 4], ['z', 1, 4], ['x', -1, 3], ['x', 1, 3]] as const) {
      const L = new T.Group(), tl = new T.Group(), k = new Taller()
      for (let i = -largo; i <= largo; i++) {
        const u = i * 10.5
        // Pilar fasciculado con basa y nervios que se pierden en la oscuridad.
        k.caja('piedra', 3.4, 1.4, 3.4, en(u, 0.7), 0.2).caja('talla', 2.9, 0.5, 2.9, en(u, 1.6), 0.15).caja('piedra', 1.7, 34, 1.7, en(u, 17), 0.2)
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) k.mas('talla', new T.CylinderGeometry(0.42, 0.42, 33, 10), en(u + a * 1.05, 17, b * 1.05))
        if (i < largo) { const w = new T.Mesh(vent, vidrio); w.position.set(u + 5.25, 6, 3.2); tl.add(w); for (const q of [-1.7, 0, 1.7]) k.caja('oscuro', 0.16, 17, 0.16, en(u + 5.25 + q, 14, 3.0), 0.02); for (let n = 0; n < 6; n++) k.caja('oscuro', 5, 0.14, 0.14, en(u + 5.25, 7.5 + n * 2.5, 3.0), 0.02); k.caja('piedra', 10.4, 5, 1, en(u + 5.25, 2.5, 3.4), 0.1) }
      }
      k.terminar(mats, L); L.add(tl); L.traverse((o) => { o.castShadow = false })
      // El vidrio mira hacia la mesa desde cualquiera de los cuatro lados.
      tl.children.forEach((w) => { w.rotation.y = Math.PI })
      L.rotation.y = eje === 'z' ? (s > 0 ? 0 : Math.PI) : s > 0 ? Math.PI / 2 : -Math.PI / 2
      L.position.set(eje === 'x' ? s * 47 : 0, Y, eje === 'z' ? s * 40 : 0)
      grupo.add(L); lados.push({ g: L, eje, s })
    }
    const niebla = new T.Mesh(suyo(new T.PlaneGeometry(110, 96).rotateX(-Math.PI / 2)), suyo(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ruido: { value: ruido }, t, color: { value: new T.Color(0x8a929c) } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D ruido; uniform float t; uniform vec3 color; varying vec2 q; void main(){ float a=texture2D(ruido,q*.012+vec2(t*.0035,-t*.002)).r*texture2D(ruido,q*.023-vec2(t*.005,t*.001)).r; vec2 d=max(abs(q)-vec2(16.,12.),0.); float r=length(d); a=smoothstep(.2,.62,a)*smoothstep(0.,4.,r)*(1.-smoothstep(16.,34.,r)); gl_FragColor=vec4(color*.42,a*.36);\n#include <colorspace_fragment>\n}' })))
    niebla.position.y = -1.7; niebla.renderOrder = 1; niebla.name = 'niebla'
    atmosfera.add(niebla)
    for (const [x2, z, q] of [[-10.5, -7.5, 2.1], [9.5, 6.5, 2.4], [12, -9, 1.6]]) atmosfera.add(haz(new T.Vector3(x2, 0, z), q, 0xffffff, ruido, t))
  }
  if (f.motas) {
    const n = f.motas, pos = new Float32Array(n * 3), s = new Float32Array(n)
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 38, Math.random() * 11, (Math.random() - 0.5) * 30], i * 3); s[i] = Math.random() }
    const g = suyo(new T.BufferGeometry()); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1))
    // Ceniza que cae y brasas que suben: todo el movimiento lo calcula la tarjeta gráfica.
    const m = suyo(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t }, vertexShader: 'attribute float s; uniform float t; varying float vS; varying float vA; void main(){ vS=s; float b=step(.82,s); vec3 p=position; p.y=mod(p.y+t*mix(-.16-s*.2,.5+s*.3,b),11.); p.x+=sin(t*.35+s*40.)*.7; p.z+=cos(t*.28+s*31.)*.7; vA=smoothstep(0.,1.2,p.y)*(1.-smoothstep(7.,11.,p.y)); vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp((.6+s)*46./-q.z,1.,4.); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying float vS; varying float vA; void main(){ float d=1.-smoothstep(.1,.5,length(gl_PointCoord-.5)); vec3 c=vS>.82?vec3(2.2,.75,.2):vec3(.5,.48,.44); gl_FragColor=vec4(c*d*vA*.55,1.); }' }))
    const k = new T.Points(g, m); k.frustumCulled = false; k.renderOrder = 10
    atmosfera.add(k)
  }
  grupo.add(atmosfera)
  return {
    grupo, lados, atmosfera,
    vestir(a) { vidrio.color.set(a.ventana).multiplyScalar(f.post ? 0.55 : 0.3); claros.color.set(a.haz).multiplyScalar(0.5); atmosfera.traverse((o) => { const u = ((o as T.Mesh).material as T.ShaderMaterial | undefined)?.uniforms; if (u?.color) u.color.value.set(o.name === 'niebla' ? a.cielo : a.haz) }) },
    dispose() { grupo.traverse((o) => { if (o instanceof T.Mesh) o.geometry.dispose() }); atmosfera.traverse((o) => { const m = (o as T.Mesh).material as T.Material | undefined; m?.dispose() }); propios.forEach((x) => x.dispose()) },
  }
}

/** Telón de la nave para los niveles que no la construyen: columnas y ventanales pintados en un cilindro. Solo se ve desde los ojos de un agente. */
export function crearTelon(ruido: T.Texture): T.Mesh<T.CylinderGeometry, T.ShaderMaterial> {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { ruido: { value: ruido }, bruma: { value: new T.Color() }, luz: { value: new T.Color() } }, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D ruido; uniform vec3 bruma; uniform vec3 luz; varying vec2 q;
void main(){ float u=q.x*26., x=fract(u)-.5, y=q.y*46.-4., n=texture2D(ruido,vec2(q.x*9.,q.y*2.)).r; vec3 c=bruma*(1.1+n*1.1);
  float ancho=.24, arco=y<17.?ancho:sqrt(max(0.,1.-pow((y-17.)/5.5,1.6)))*ancho, v=smoothstep(arco+.012,arco-.012,abs(x))*step(6.,y)*step(y,22.5);
  float reja=step(.02,abs(x))*step(.06,abs(fract(y*.42)-.5)); c=mix(c,luz*(.34+.3*n)*(1.-.4*smoothstep(8.,22.,y)),v*reja);
  float col=smoothstep(.5,.4,.5-abs(x))*0.+smoothstep(.36,.4,abs(x)); c=mix(c,bruma*(1.9+2.2*(abs(x)-.36)/.14)+vec3(.02),col*.8);
  c=mix(c,bruma*.8,smoothstep(20.,40.,y)); c+=luz*.05*exp(-abs(y-3.)*.3); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })
  const k = new T.Mesh(new T.CylinderGeometry(58, 58, 46, 48, 1, true).translate(0, 15, 0), m); k.visible = false; k.renderOrder = -5
  return k
}

export const BRASEROS: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
/** Mesa de guerra: marco forjado con regla en pulgadas, paneles, torres de esquina y braseros. */
export function crearMesa(f: Perfil, mats: Materiales): T.Group {
  const t = new Taller(), fino = f.detalle > 1, medio = f.detalle > 0, X = 15, Z = 11, H = -3.4
  t.caja('oscuro', 30, 1, 22, en(0, -0.53), 0.02)
  for (const [largo, lejos, giro] of [[X, Z, 0], [X, Z, Math.PI], [Z, X, Math.PI / 2], [Z, X, -Math.PI / 2]] as const) {
    t.base.makeRotationY(giro)
    const q = lejos
    t.caja('laton', largo * 2 + 0.24, 0.1, 0.12, en(0, 0.015, q + 0.06), 0.025)
    t.caja('oscuro', largo * 2 + 0.5, 0.5, 0.42, en(0, -0.2, q + 0.32, -0.12), 0.05)
    t.caja('metal', largo * 2 + 2.4, 0.74, 1.05, en(0, -0.14, q + 1.02), 0.12)
    t.caja('laton', largo * 2 + 1.6, 0.05, 0.07, en(0, 0.245, q + 0.62), 0.015).caja('laton', largo * 2 + 1.6, 0.05, 0.07, en(0, 0.245, q + 1.42), 0.015)
    t.caja('oscuro', largo * 2 + 2.6, 0.24, 1.35, en(0, -0.62, q + 0.98), 0.08).caja('metal', largo * 2 + 1.8, H * -1 - 0.7, 0.7, en(0, (H - 0.7) / 2, q + 0.7), 0.05, 0.6)
    // Regla: una marca por pulgada y otra mayor cada cinco, medidas desde la esquina.
    if (medio) for (let i = 0; i <= largo * 2; i++) { const g = i % 5 === 0; t.caja('laton', g ? 0.055 : 0.03, 0.03, g ? 0.36 : 0.2, en(-largo + i, 0.24, q + 0.68 + (g ? 0.18 : 0.1)), 0.006) }
    if (medio) for (let i = 0; i < largo; i++) t.mas('laton', new T.SphereGeometry(0.085, 10, 5, 0, 6.3, 0, 1.6), en(-largo + 1 + i * 2, 0.225, q + 1.24))
    // Ménsulas y paneles ojivales del faldón.
    const n = Math.round(largo / 2.5)
    for (let i = 0; i <= n; i++) { const x = -largo + (i * largo * 2) / n; t.caja('oscuro', 0.6, 2.5, 0.5, en(x, -2, q + 1.2), 0.08).caja('laton', 0.7, 0.12, 0.6, en(x, -0.82, q + 1.22), 0.03); if (fino && i < n) { const s = new T.Shape(ojiva(2.3, 0.7)); s.holes.push(new T.Path(ojiva(1.9, 0.62, 0.12).reverse())); t.mas('laton', new T.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }), en(x + largo / n, H + 0.05, q + 1.04, 0, 0, 0, new T.Vector3(1, 0.86, 1))) } }
    if (fino) for (const s of [-1, 1]) t.tubo('oxido', [[s * (largo - 1), -0.42, q + 1.62], [s * 2, -0.42, q + 1.66]], 0.07, 7, 2).tubo('goma', [[s * (largo - 1.4), -0.56, q + 1.6], [s * largo * 0.55, -0.72, q + 1.68], [s * 1.6, -0.55, q + 1.6]], 0.045, 6, 14, 0.5)
    // Medallón central de cada lado.
    t.mas('oscuro', new T.CylinderGeometry(0.62, 0.7, 0.16, 12), en(0, 0.27, q + 1.02)).mas('laton', new T.TorusGeometry(0.54, 0.05, 6, 24), en(0, 0.36, q + 1.02, Math.PI / 2)); if (medio) for (let i = 0; i < 8; i++) t.caja('laton', 0.07, 0.05, i % 2 ? 0.26 : 0.4, en(Math.sin((i * Math.PI) / 4) * 0.27, 0.37, q + 1.02 + Math.cos((i * Math.PI) / 4) * 0.27, 0, (i * Math.PI) / 4), 0.015)
  }
  t.base.identity()
  for (const [a, b] of BRASEROS) {
    const x = a * (X + 1.05), z = b * (Z + 1.05), oct = (mat: 'oscuro' | 'metal' | 'laton', r1: number, r2: number, h: number, y: number) => t.mas(mat, new T.CylinderGeometry(r1, r2, h, 8).toNonIndexed(), en(x, y, z, 0, Math.PI / 8))
    oct('oscuro', 1.05, 1.2, 3.2, -1.9); oct('metal', 1.18, 1.18, 0.3, -0.2); oct('oscuro', 0.98, 1.1, 0.34, 0.1); oct('laton', 1.06, 1.06, 0.07, 0.29); oct('metal', 0.62, 0.86, 0.3, 0.46)
    t.mas('oscuro', new T.LatheGeometry([[0.05, 0], [0.42, 0.04], [0.72, 0.24], [0.84, 0.5], [0.78, 0.52], [0.66, 0.3], [0.3, 0.16], [0, 0.14]].map((p) => new T.Vector2(p[0], p[1])), fino ? 28 : 14), en(x, 0.6, z)).mas('laton', new T.TorusGeometry(0.82, 0.045, 6, 28), en(x, 1.1, z, Math.PI / 2))
    if (medio) for (let i = 0; i < 8; i++) { const g = (i * Math.PI) / 4 + Math.PI / 8; t.mas('laton', new T.ConeGeometry(0.06, 0.26, 4), en(x + Math.cos(g) * 0.84, 1.24, z + Math.sin(g) * 0.84)).caja('oscuro', 0.12, 0.44, 0.2, en(x + Math.cos(g) * 0.98, 0.2, z + Math.sin(g) * 0.98, 0, -g), 0.03) }
    for (let i = 0; i < (medio ? 15 : 7); i++) { const g = i * 2.4, q = Math.sqrt(i / 15) * 0.6; t.mas(i % 3 ? 'brasa' : 'goma', new T.DodecahedronGeometry(0.13 + (i % 4) * 0.02, 0), en(x + Math.cos(g) * q, 0.96, z + Math.sin(g) * q, g, g * 2)) }
  }
  return t.terminar(mats)
}
