/**
 * Lo que se mueve alrededor de la mesa: estandartes, incensarios que oscilan, válvulas que sueltan vapor, un ventilador
 * a contraluz y un cráneo mecánico que vigila la batalla. Es solo ambiente: nunca entra en el tablero ni tapa una ficha.
 */
import * as T from 'three'
import type { Materiales } from './materiales3d'
import type { Perfil } from './perfiles'
import { en, Taller } from './taller3d'

export interface Vida { grupo: T.Group; animar(t: number): void; vestir(paño: number, luz: number): void; dispose(): void }
const PISO = -3.4
/** Tela con caída propia: la punta ondea más que el travesaño. */
function estandarte(): string {
  const c = document.createElement('canvas'); c.width = 256; c.height = 640
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 640)
  g.addColorStop(0, '#b9b2a4'); g.addColorStop(0.75, '#8b8478'); g.addColorStop(1, '#4a443c')
  x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 0); x.lineTo(256, 560); x.lineTo(192, 610); x.lineTo(128, 566); x.lineTo(64, 624); x.lineTo(0, 556); x.fill()
  x.globalCompositeOperation = 'source-atop'
  x.strokeStyle = '#e8d9a8'; x.lineWidth = 9; x.strokeRect(16, 14, 224, 512); x.lineWidth = 3; x.strokeRect(30, 28, 196, 484)
  // Emblema propio de la casa: antorcha dentro de una rueda dentada.
  x.translate(128, 210); x.strokeStyle = x.fillStyle = '#f1e2b4'; x.lineWidth = 11; x.beginPath(); x.arc(0, 0, 62, 0, 7); x.stroke()
  for (let i = 0; i < 12; i++) { x.save(); x.rotate((i * Math.PI) / 6); x.fillRect(-9, -84, 18, 20); x.restore() }
  x.fillRect(-8, -8, 16, 62); x.fillRect(-20, -14, 40, 9); x.beginPath(); x.moveTo(0, -52); x.quadraticCurveTo(26, -26, 11, -14); x.lineTo(-11, -14); x.quadraticCurveTo(-26, -28, 0, -52); x.fill()
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.fillStyle = '#e8d9a8'; for (let i = 0; i < 5; i++) x.fillRect(58, 330 + i * 30, 140 - (i % 2) * 34, 7)
  x.fillStyle = '#17110c'; for (let i = 0; i < 260; i++) { x.globalAlpha = 0.05 + ((i * 37) % 10) / 90; x.fillRect((i * 73) % 256, (i * 151) % 640, 2 + (i % 5), 8 + ((i * 13) % 60)) }
  return c.toDataURL('image/png')
}
export function crearVida(f: Perfil, mats: Materiales, ruido: T.Texture, t: { value: number }): Vida {
  const grupo = new T.Group(), propios: { dispose(): void }[] = [], suyo = <X extends { dispose(): void }>(x: X) => { propios.push(x); return x }
  const color = { value: new T.Color(0x6d1f1a) }, luz = { value: new T.Color(0xffe2b8) }, pendulos: { g: T.Group; k: number; f: number }[] = []
  if (!f.nave) return { grupo, animar() {}, vestir() {}, dispose() {} }
  /* estandartes entre los pilares */
  const tela = suyo(new T.TextureLoader().load(estandarte())); tela.colorSpace = T.SRGBColorSpace; tela.anisotropy = f.aniso
  const paño = suyo(new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, uniforms: { t, tela: { value: tela }, color, luz, ruido: { value: ruido } },
    vertexShader: 'uniform float t; varying vec2 vUv; varying float vL; void main(){ vUv=uv; vec4 b=instanceMatrix*vec4(0.,0.,0.,1.); float s=b.x*.7+b.z*.4, k=pow(1.-uv.y,1.4); vec3 p=position; float a=sin(t*.9+s+p.x*1.1+uv.y*3.)*.34+sin(t*1.7+s*2.+uv.y*6.)*.1; p.z+=a*k; vL=.72+cos(t*.9+s+p.x*1.1+uv.y*3.)*.3*k; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p,1.); }',
    fragmentShader: 'uniform sampler2D tela; uniform sampler2D ruido; uniform vec3 color; uniform vec3 luz; varying vec2 vUv; varying float vL; void main(){ vec4 c=texture2D(tela,vUv); if(c.a<.4) discard; float oro=smoothstep(.62,.8,c.r)*smoothstep(.1,.24,c.r-c.b); vec3 k=mix(color*(.35+c.r),c.rgb*vec3(.95,.72,.38),oro); k*=.6+texture2D(ruido,vUv*vec2(1.4,3.)).r*.7; gl_FragColor=vec4(k*vL*luz*.34,1.);\n#include <colorspace_fragment>\n}' }))
  const sitios: [number, number, number][] = [[-21, -33.5, 0], [0, -33.5, 0], [21, -33.5, 0], [-21, 33.5, Math.PI], [0, 33.5, Math.PI], [21, 33.5, Math.PI], [-40.5, -10.5, Math.PI / 2], [-40.5, 10.5, Math.PI / 2], [40.5, -10.5, -Math.PI / 2], [40.5, 10.5, -Math.PI / 2]]
  const telas = new T.InstancedMesh(suyo(new T.PlaneGeometry(4.4, 11, 10, 22)), paño, sitios.length); telas.frustumCulled = false
  sitios.forEach(([x, z, g], i) => telas.setMatrixAt(i, new T.Matrix4().makeRotationY(g).setPosition(x, PISO + 13.5, z)))
  grupo.add(telas)
  /* incensarios colgados de la bóveda: brasa, cadena y humo */
  const taller = new Taller()
  for (const [x, z, k] of [[-22, -16, 1], [22, -16, 1.15], [-23, 15, 1.1], [23, 16, 0.95]]) {
    const g = new T.Group(); g.position.set(x, 21, z)
    const largo = 17 * k
    for (let i = 0; i < 26; i++) taller.mas('oscuro', new T.TorusGeometry(0.16, 0.045, 5, 8), en(0, -i * (largo / 26), 0, 0, (i % 2) * 1.571))
    taller.mas('laton', new T.SphereGeometry(0.75, 14, 8, 0, 6.3, 1.5, 1.7), en(0, -largo - 0.5, 0)).mas('laton', new T.ConeGeometry(0.8, 0.9, 10), en(0, -largo + 0.35, 0)).mas('brasa', new T.SphereGeometry(0.5, 10, 6), en(0, -largo - 0.36, 0))
    for (let i = 0; i < 6; i++) taller.mas('oscuro', new T.BoxGeometry(0.06, 0.55, 0.06), en(Math.cos(i * 1.047) * 0.68, -largo - 0.18, Math.sin(i * 1.047) * 0.68))
    taller.terminar(mats, g); g.traverse((o) => { o.castShadow = false }); grupo.add(g); pendulos.push({ g, k: 0.075 * k, f: 0.62 / Math.sqrt(k) })
  }
  /* válvulas de vapor en el suelo, junto a los pilares */
  const vapor = suyo(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t, ruido: { value: ruido }, luz },
    vertexShader: 'varying vec2 q; varying float s; void main(){ q=uv; vec4 c=instanceMatrix*vec4(0.,0.,0.,1.); s=fract(c.x*.31+c.z*.17); vec3 w=(modelMatrix*c).xyz, d=cameraPosition-w; vec3 r=normalize(vec3(d.z,0.,-d.x)); gl_Position=projectionMatrix*viewMatrix*vec4(w+r*position.x*(1.+uv.y*1.4)+vec3(0.,position.y,0.),1.); }',
    fragmentShader: 'uniform float t; uniform sampler2D ruido; uniform vec3 luz; varying vec2 q; varying float s; void main(){ float ciclo=fract(t*.07+s), fuerza=smoothstep(0.,.06,ciclo)*(1.-smoothstep(.34,.62,ciclo)); if(fuerza<.01) discard; float n=texture2D(ruido,vec2(q.x*.5+s,q.y*.5-t*.42)).r*texture2D(ruido,vec2(q.x*.9-s,q.y*.8-t*.7)).g; float a=smoothstep(.1,.42,n)*(1.-smoothstep(.12,.5,abs(q.x-.5)))*smoothstep(0.,.08,q.y)*(1.-smoothstep(.45,1.,q.y))*fuerza*.42; if(a<.01) discard; gl_FragColor=vec4(luz*.26,a);\n#include <colorspace_fragment>\n}' }))
  const bocas: [number, number][] = [[-26, -6], [26, 5], [-9, -22], [13, 22], [27, -19], [-27, 20]], nubes = new T.InstancedMesh(suyo(new T.PlaneGeometry(5, 11).translate(0, 5.5, 0)), vapor, bocas.length)
  bocas.forEach(([x, z], i) => { nubes.setMatrixAt(i, new T.Matrix4().makeTranslation(x, PISO + 0.2, z)); const k = new Taller(); k.mas('oscuro', new T.CylinderGeometry(0.7, 0.85, 0.35, 10), en(x, PISO + 0.17, z)).mas('oxido', new T.TorusGeometry(0.55, 0.1, 6, 14), en(x, PISO + 0.36, z, 1.571)); k.terminar(mats, grupo) })
  nubes.frustumCulled = false; nubes.renderOrder = 6; grupo.add(nubes)
  /* ventilador industrial a contraluz, tras el muro del fondo */
  const aspas = new T.Group(), kv = new Taller()
  for (let i = 0; i < 6; i++) kv.caja('oscuro', 0.9, 5.4, 0.2, en(Math.sin(i * 1.047) * 2.9, Math.cos(i * 1.047) * 2.9, 0, 0, 0.5, -i * 1.047), 0.05)
  kv.mas('metal', new T.CylinderGeometry(0.9, 0.9, 0.8, 14), en(0, 0, 0, 1.571)); kv.terminar(mats, aspas)
  const cerco = new T.Group(), kc = new Taller(); kc.mas('oxido', new T.TorusGeometry(6.1, 0.42, 8, 40)); for (const g of [0, 1.571]) kc.caja('oxido', 0.3, 12, 0.3, en(0, 0, 0.6, 0, 0, g), 0.05); kc.terminar(mats, cerco)
  const brillo = new T.Mesh(suyo(new T.CircleGeometry(5.8, 40)), suyo(new T.MeshBasicMaterial({ color: 0xffffff, fog: false }))); brillo.position.z = -1.4
  const hueco = new T.Group(); hueco.add(aspas, cerco, brillo); hueco.position.set(0, PISO + 21, -36.2); hueco.traverse((o) => { o.castShadow = false }); grupo.add(hueco)
  /* cráneo mecánico: vuela por fuera del marco con su foco */
  const craneo = new T.Group(), kk = new Taller()
  kk.mas('piedra', new T.SphereGeometry(0.42, 16, 12), en(0, 0, 0, 0, 0, 0, new T.Vector3(0.86, 1, 1.05))).caja('piedra', 0.42, 0.26, 0.36, en(0, -0.36, 0.16), 0.08).caja('metal', 0.95, 0.12, 0.16, en(0, 0.08, -0.32), 0.04).mas('laton', new T.TorusGeometry(0.17, 0.05, 6, 14), en(0.17, 0.04, 0.4)).mas('oscuro', new T.SphereGeometry(0.12, 8, 6), en(-0.17, 0.03, 0.36))
  for (const x of [-0.2, 0, 0.2]) kk.tubo('goma', [[x, -0.4, -0.1], [x * 1.4, -0.85, -0.2], [x * 1.1, -1.25, 0.05]], 0.03, 5, 8, 0.5)
  kk.terminar(mats, craneo); craneo.traverse((o) => { o.castShadow = false })
  const ojo = new T.Mesh(suyo(new T.SphereGeometry(0.11, 10, 8)), suyo(new T.MeshBasicMaterial({ color: new T.Color(0xff3a1c).multiplyScalar(4) }))); ojo.position.set(0.17, 0.04, 0.42)
  const foco = new T.Mesh(suyo(new T.ConeGeometry(1.7, 7, 24, 1, true).translate(0, -3.5, 0).rotateX(-Math.PI / 2)), suyo(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying float h; varying vec3 vN; varying vec3 vV; void main(){ h=uv.y; vN=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); vV=-p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float h; varying vec3 vN; varying vec3 vV; void main(){ float f=min(1.,abs(dot(normalize(vN+1e-5),normalize(vV)))); gl_FragColor=vec4(vec3(1.,.34,.16)*f*f*pow(clamp(h,0.,1.),2.2)*.16,1.); }' }))); foco.position.copy(ojo.position)
  craneo.add(ojo, foco); craneo.scale.setScalar(1.25); grupo.add(craneo)
  const animar = (s: number) => {
    for (const [i, p] of pendulos.entries()) { p.g.rotation.x = Math.sin(s * p.f + i * 1.7) * p.k; p.g.rotation.z = Math.cos(s * p.f * 0.93 + i) * p.k * 0.8 }
    aspas.rotation.z = -s * 0.7
    // Recorre un óvalo por fuera del marco y se gira a mirar lo que pasa en el centro.
    const a = s * 0.085, x = Math.cos(a) * 21.5, z = Math.sin(a) * 17.5
    craneo.position.set(x, 4.6 + Math.sin(s * 0.8) * 0.5, z); craneo.rotation.y = Math.atan2(-x, -z) + Math.sin(s * 0.33) * 0.5; craneo.rotation.x = 0.16 + Math.sin(s * 0.5) * 0.08
  }
  animar(0)
  return { grupo, animar, vestir(p, l) { color.value.set(p); luz.value.set(l); (brillo.material as T.MeshBasicMaterial).color.set(l).multiplyScalar(f.post ? 0.8 : 0.4) }, dispose() { grupo.traverse((o) => { if (o instanceof T.Mesh) o.geometry.dispose() }); propios.forEach((x) => x.dispose()) } }
}
