import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Dado, Resultado } from '../motor/dados'
import { componer, deA, girar, lanzar, vestirCara, CARAS, type Caida, type Giro } from './fisicaDados'

export interface Tinte { cuerpo: string; punto: string; canto: string }
export interface DadoVisto { dado: Dado; r: Resultado; tinte: Tinte }
export interface Sitio { x: number; y: number; lado: number }

/* ── un solo contexto gráfico para todas las bandejas: los móviles limitan cuántos puede haber ── */
let taller: { r: T.WebGLRenderer; escena: T.Scene; luz: T.DirectionalLight; suelo: T.Mesh; geo: T.BufferGeometry; aro: T.BufferGeometry } | null = null, w0 = 0, h0 = 0
const caras = new Map<string, T.MeshPhysicalMaterial[]>()
function abrir() {
  if (taller) return taller
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.setClearColor(0, 0)
  const escena = new T.Scene(), pm = new T.PMREMGenerator(r)
  escena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; escena.environmentIntensity = 0.34; pm.dispose()
  const luz = new T.DirectionalLight(0xffe6c4, 1.9); luz.position.set(-5, 9, -3.5); luz.castShadow = true; luz.shadow.mapSize.setScalar(1024); luz.shadow.bias = -0.0008; luz.shadow.normalBias = 0.02; luz.shadow.radius = 5
  const suelo = new T.Mesh(new T.PlaneGeometry(60, 20).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.62 })); suelo.receiveShadow = true
  escena.add(luz, luz.target, suelo, new T.HemisphereLight(0xb9cbe0, 0x2a1c10, 0.45))
  r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdido = true })
  taller = { r, escena, luz, suelo, geo: new RoundedBoxGeometry(1, 1, 1, 5, 0.13), aro: new T.PlaneGeometry(1.75, 1.75).rotateX(-Math.PI / 2) }
  return taller
}
let perdido = false
export const bandejaDisponible = () => { if (perdido) return false; try { abrir(); return true } catch { perdido = true; return false } }

const PUNTOS: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }
/** Seis caras grabadas con el tinte del bando. `null` es el dado guardado sin tirar: lleva un escudo. */
function materiales(t: Tinte, guardado: boolean): T.MeshPhysicalMaterial[] {
  const k = `${t.cuerpo}${t.punto}${guardado}`, ya = caras.get(k)
  if (ya) return ya
  const L = 192, ms = [2, 5, 1, 6, 3, 4].map((v) => {
    const lienzo = () => { const c = document.createElement('canvas'); c.width = c.height = L; return [c, c.getContext('2d')!] as const }
    const [c, x] = lienzo(), [b, y] = lienzo()
    const f = x.createLinearGradient(0, 0, L, L); f.addColorStop(0, t.cuerpo); f.addColorStop(1, `#${new T.Color(t.cuerpo).multiplyScalar(0.62).getHexString()}`); x.fillStyle = f; x.fillRect(0, 0, L, L)
    // Vetas del hueso teñido y filete del canto.
    x.globalAlpha = 0.16; for (let i = 0; i < 26; i++) { x.strokeStyle = i % 2 ? '#000' : '#fff'; x.lineWidth = 0.6 + (i % 3) * 0.5; x.beginPath(); const a = (i * 53) % L; x.moveTo(a, 0); x.bezierCurveTo(a + 22, L * 0.3, a - 26, L * 0.6, a + 12, L); x.stroke() } x.globalAlpha = 1
    x.strokeStyle = t.canto; x.lineWidth = 5; x.strokeRect(15, 15, L - 30, L - 30)
    y.fillStyle = '#c0c0c0'; y.fillRect(0, 0, L, L); y.strokeStyle = '#707070'; y.lineWidth = 6; y.strokeRect(15, 15, L - 30, L - 30)
    if (guardado) { const p = new Path2D('M96 40c22 13 38 16 54 16 0 54-20 82-54 100-34-18-54-46-54-100 16 0 32-3 54-16Z'); x.fillStyle = t.punto; x.fill(p); y.fillStyle = '#303030'; y.fill(p) }
    else for (const [a, d] of PUNTOS[v]) {
      const px = L / 2 + a * 45, py = L / 2 + d * 45, R = v === 1 ? 23 : 17
      x.fillStyle = '#000a'; x.beginPath(); x.arc(px, py, R + 4, 0, 7); x.fill(); x.fillStyle = v === 6 ? '#ffd877' : t.punto; x.beginPath(); x.arc(px, py, R, 0, 7); x.fill()
      const g = y.createRadialGradient(px, py, 2, px, py, R + 3); g.addColorStop(0, '#101010'); g.addColorStop(0.8, '#3a3a3a'); g.addColorStop(1, '#c0c0c0'); y.fillStyle = g; y.beginPath(); y.arc(px, py, R + 3, 0, 7); y.fill()
    }
    const mapa = new T.CanvasTexture(c), rel = new T.CanvasTexture(b); mapa.colorSpace = T.SRGBColorSpace; mapa.anisotropy = rel.anisotropy = 4
    return new T.MeshPhysicalMaterial({ map: mapa, bumpMap: rel, bumpScale: 2.2, roughness: 0.36, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.18 })
  })
  caras.set(k, ms)
  return ms
}
const RESPLANDOR = { vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; uniform float k; uniform float dest; varying vec2 q; void main(){ vec2 a=abs(q); float d=max(a.x,a.y), r=length(max(a-.44,0.)); float halo=(1.-smoothstep(0.,.5,r))*.55; float marco=smoothstep(.60,.63,d)*(1.-smoothstep(.68,.72,d))*dest; float rayo=dest*(1.-smoothstep(0.,.95,length(q)))*pow(abs(sin(atan(q.y,q.x)*6.)),10.)*.7; gl_FragColor=vec4(c*(halo+marco+rayo)*k,0.); }' }
const COLOR: Record<Resultado, number> = { critico: 0xffb52e, normal: 0x9fc6e6, fallo: 0x40100a }

interface Pieza { g: T.Group; m: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial[]>; aro: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; visto: DadoVisto; giro: Giro; de: { p: T.Vector3; q: T.Quaternion }; a: { p: T.Vector3; q: T.Quaternion }; vuela: number; luz: number; sel: number }
const suave = (t: number) => t * t * (3 - 2 * t), azar = Math.random
export interface Avisos { quieta(si: boolean): void; golpe(fuerza: number): void; revela(r: Resultado): void }

/** Una bandeja: lanza, coloca en orden y revela. Se dibuja en su propio lienzo 2D. */
export class Bandeja3D {
  private ps: Pieza[] = []; private grupo = new T.Group(); private cam = new T.PerspectiveCamera(20, 1, 1, 60)
  private x: CanvasRenderingContext2D
  private caida: Caida | null = null; private indices: number[] = []; private t = 0; private fase: 'quieta' | 'rueda' | 'coloca' | 'revela' = 'quieta'; private antes = 0; private id = 0; private golpe = 0; private revelados = 0
  private W = 6; private D = 2.8; private pxs = 54; private w = 1; private h = 1
  private elegidos = new Set<number>(); private vivo = true; private seguro = 0
  /** Orden en pantalla: primero lo guardado y los críticos, al final los fallos */
  orden: number[] = []
  constructor(private lienzo: HTMLCanvasElement, private avisos: Avisos, private ordena = true) { this.x = lienzo.getContext('2d')! }
  /** Ajusta la bandeja al hueco. Devuelve el alto que necesita. */
  medir(ancho: number, n: number): number {
    this.pxs = ancho < 330 ? 48 : ancho < 520 ? 52 : 58
    this.w = Math.max(120, ancho); this.W = this.w / this.pxs
    this.D = Math.max(2.9, this.filas(n) * 1.42 + 0.7); this.h = Math.round(this.D * 0.98 * this.pxs)
    const k = Math.min(2, devicePixelRatio)
    this.lienzo.width = Math.round(this.w * k); this.lienzo.height = Math.round(this.h * k); this.lienzo.style.height = `${this.h}px`
    const f = Math.tan((this.cam.fov * Math.PI) / 360), d = this.h / this.pxs / 2 / f, tilt = 0.24
    this.cam.aspect = this.w / this.h; this.cam.position.set(0, Math.cos(tilt) * d, Math.sin(tilt) * d); this.cam.lookAt(0, 0.3, 0); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld()
    if (this.ps.length && this.fase === 'quieta') { this.asignar(); this.ps.forEach((p) => { p.g.position.copy(p.a.p) }) }
    this.pintar()
    return this.h
  }
  private porFila(n: number) { return Math.max(1, Math.min(n, Math.floor((this.W - 0.3) / 1.32))) }
  private filas(n: number) { return Math.ceil(n / this.porFila(n)) || 1 }
  private hueco(k: number, n: number) { const c = this.porFila(n), f = Math.floor(k / c), en = Math.min(c, n - f * c), filas = this.filas(n), paso = Math.min(1.5, (this.W - 0.2) / c); return new T.Vector3(((k % c) - (en - 1) / 2) * paso, 0.5, (f - (filas - 1) / 2) * 1.42) }
  /** Dónde queda cada dado en el lienzo, para colocar encima su botón. */
  sitios(): Sitio[] { return this.ps.map((p) => { const v = p.a.p.clone().setY(0.6).project(this.cam); return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h, lado: this.pxs * 1.16 } }) }
  private asignar() {
    const peso = (p: Pieza) => (p.visto.dado.valor === null ? 0 : { critico: 1, normal: 2, fallo: 3 }[p.visto.r])
    this.orden = this.ps.map((_, i) => i)
    if (this.ordena) this.orden.sort((a, b) => peso(this.ps[a]) - peso(this.ps[b]) || (this.ps[b].visto.dado.valor ?? 9) - (this.ps[a].visto.dado.valor ?? 9) || a - b)
    this.orden.forEach((i, k) => this.ps[i].a.p.copy(this.hueco(k, this.ps.length)))
  }
  private pieza(v: DadoVisto): Pieza {
    const { geo, aro } = abrir(), g = new T.Group(), m = new T.Mesh(geo, materiales(v.tinte, v.dado.valor === null).map((x) => x.clone())), a = new T.Mesh(aro, new T.ShaderMaterial({ ...RESPLANDOR, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: { c: { value: new T.Color() }, k: { value: 0 }, dest: { value: 0 } } }))
    m.castShadow = m.receiveShadow = true; g.add(m); a.renderOrder = -1
    this.grupo.add(g, a)
    return { g, m, aro: a, visto: v, giro: [0, 0, 0, 1], de: { p: new T.Vector3(), q: new T.Quaternion() }, a: { p: new T.Vector3(0, 0.5, 0), q: new T.Quaternion() }, vuela: 0, luz: 0, sel: 0 }
  }
  private quitar(p: Pieza) { this.grupo.remove(p.g, p.aro); p.m.material.forEach((m) => m.dispose()); p.aro.material.dispose() }
  /** Postura final de un dado: su cara arriba y los puntos derechos. */
  private postura(valor: number | null): Giro { return valor === null ? [0, 0, 0, 1] : deA(CARAS[[2, 5, 1, 6, 3, 4].indexOf(valor)], [0, 1, 0]) }
  /**
   * Muestra estos dados. Con `animar`, ruedan solo los nuevos y los repetidos; sin él, aparecen ya en su sitio.
   */
  poner(vs: DadoVisto[], animar: boolean) {
    const tira: number[] = []
    if (this.ps.length !== vs.length) { this.ps.forEach((p) => this.quitar(p)); this.ps = vs.map((v) => this.pieza(v)); vs.forEach((v, i) => { if (v.dado.valor !== null) tira.push(i) }) }
    else vs.forEach((v, i) => { const p = this.ps[i], a = p.visto; p.visto = v; if (v.dado.valor !== a.dado.valor || v.dado.repetido !== a.dado.repetido) { if (v.dado.repetido && !a.dado.repetido) tira.push(i); else if (v.dado.valor !== null) p.giro = this.postura(v.dado.valor) } })
    this.asignar()
    if (!animar || !tira.length) { this.ps.forEach((p) => { p.giro = this.postura(p.visto.dado.valor); p.a.q.identity(); p.g.position.copy(p.a.p); p.g.quaternion.identity(); p.m.quaternion.set(...p.giro); p.luz = 1 }); this.acabar(); return }
    this.indices = tira
    const quietos = this.ps.length > tira.length && tira.length < this.ps.length
    this.caida = lanzar(tira.length, this.W, this.D - (quietos ? 0.5 : 0), azar, azar() < 0.5 ? -1 : 1)
    tira.forEach((i, k) => { const p = this.ps[i]; p.giro = vestirCara(p.visto.dado.valor!, this.caida!.arriba[k]); p.m.quaternion.set(...p.giro); p.luz = 0 })
    // Los que no se tiran esperan al fondo, apartados del lanzamiento.
    this.ps.forEach((p, i) => { p.de.p.copy(p.g.position); p.de.q.copy(p.g.quaternion); p.vuela = tira.includes(i) ? 1 : 0; if (!p.vuela && !p.g.position.lengthSq()) { p.giro = this.postura(p.visto.dado.valor); p.m.quaternion.set(...p.giro) } })
    this.t = 0; this.golpe = 0; this.revelados = 0; this.fase = 'rueda'
    this.avisos.quieta(false)
    // Si el navegador deja de dibujar (pestaña tapada), la partida no espera.
    clearTimeout(this.seguro); this.seguro = window.setTimeout(() => this.saltar(), 3300)
    this.arranca()
  }
  private arranca() { cancelAnimationFrame(this.id); this.antes = performance.now(); const paso = (t: number) => { if (!this.vivo) return; const dt = Math.min(0.05, (t - this.antes) / 1000); this.antes = t; if (this.avanzar(dt)) this.id = requestAnimationFrame(paso); this.pintar() }; this.id = requestAnimationFrame(paso) }
  get rodando() { return this.fase !== 'quieta' }
  /** Un toque en cualquier sitio lleva directamente al resultado. */
  saltar() { if (this.fase === 'quieta') return; this.prepararColocacion(); this.ps.forEach((p) => { p.g.position.copy(p.a.p); p.g.quaternion.copy(p.a.q); p.luz = 1 }); this.acabar() }
  private acabar() { this.fase = 'quieta'; this.caida = null; clearTimeout(this.seguro); this.avisos.quieta(true); this.arranca() }
  elegir(is: number[]) { const s = new Set(is); if (s.size === this.elegidos.size && is.every((i) => this.elegidos.has(i))) return; this.elegidos = s; if (this.fase === 'quieta') this.arranca() }
  private prepararColocacion() {
    if (this.fase === 'rueda' && this.caida) this.cuadro(this.caida.cuadros - 1)
    this.ps.forEach((p) => {
      p.de.p.copy(p.g.position); p.de.q.copy(p.g.quaternion)
      if (!p.vuela) { p.a.q.identity(); return }
      // Se endereza al cuarto de vuelta más cercano, para que los puntos se lean rectos sin dar un giro raro.
      const q: Giro = [p.g.quaternion.x, p.g.quaternion.y, p.g.quaternion.z, p.g.quaternion.w], e = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [number, number, number][]).map((c) => girar(q, c)).find((v) => Math.abs(v[1]) < 0.5)!, an = Math.atan2(e[0], e[2]), resto = an - Math.round(an / (Math.PI / 2)) * (Math.PI / 2)
      const f = componer([0, Math.sin(-resto / 2), 0, Math.cos(resto / 2)], q); p.a.q.set(...f)
    })
  }
  private cuadro(k: number) { const c = this.caida!, i = Math.min(c.cuadros - 1, Math.floor(k)), j = Math.min(c.cuadros - 1, i + 1), u = k - i, qa = new T.Quaternion(), qb = new T.Quaternion(), va = new T.Vector3(), vb = new T.Vector3(); this.indices.forEach((d, n) => { const a = (i * c.n + n) * 7, b = (j * c.n + n) * 7, p = this.ps[d]; va.fromArray(c.datos, a); vb.fromArray(c.datos, b); qa.fromArray(c.datos, a + 3); qb.fromArray(c.datos, b + 3); p.g.position.lerpVectors(va, vb, u); if (this.indices.length < this.ps.length) p.g.position.z += 0.25; p.g.quaternion.slerpQuaternions(qa, qb, u) }) }
  private avanzar(dt: number): boolean {
    this.t += dt
    let sigue = this.fase !== 'quieta'
    if (this.fase === 'rueda') {
      const c = this.caida!, k = this.t / c.paso
      while (this.golpe < c.golpes.length && c.golpes[this.golpe].t <= this.t) this.avisos.golpe(c.golpes[this.golpe++].fuerza)
      this.cuadro(Math.min(k, c.cuadros - 1))
      this.ps.forEach((p, i) => { if (!p.vuela) { const u = suave(Math.min(1, this.t / 0.22)); p.g.position.lerpVectors(p.de.p, new T.Vector3((i - (this.ps.length - 1) / 2) * Math.min(0.9, (this.W - 1) / this.ps.length), 0.35, -this.D / 2 + 0.35), u); p.g.scale.setScalar(1 - 0.35 * u) } })
      if (k >= c.cuadros - 1) { this.prepararColocacion(); this.fase = 'coloca'; this.t = 0 }
    } else if (this.fase === 'coloca') {
      const u = suave(Math.min(1, this.t / 0.3))
      this.ps.forEach((p) => { p.g.position.lerpVectors(p.de.p, p.a.p, u); p.g.position.y += Math.sin(u * Math.PI) * 0.35; p.g.quaternion.slerpQuaternions(p.de.q, p.a.q, u); if (!p.vuela) p.g.scale.setScalar(0.65 + 0.35 * u) })
      if (this.t >= 0.3) { this.fase = 'revela'; this.t = 0 }
    } else if (this.fase === 'revela') {
      // De uno en uno y en orden: se cuenta la tirada, no se enseña de golpe.
      const cada = Math.min(0.085, 0.5 / this.ps.length)
      while (this.revelados < this.ps.length && this.t >= this.revelados * cada) { const p = this.ps[this.orden[this.revelados++]]; if (!p.luz) { p.luz = 0.001; this.avisos.revela(p.visto.r) } }
      if (this.revelados >= this.ps.length && this.t > this.ps.length * cada + 0.1) this.acabar()
    }
    this.ps.forEach((p, i) => {
      if (p.luz > 0 && p.luz < 1) { p.luz = Math.min(1, p.luz + dt * 4.5); sigue = true }
      const s = this.elegidos.has(i) ? 1 : 0; if (Math.abs(s - p.sel) > 0.01) { p.sel += (s - p.sel) * Math.min(1, dt * 16); sigue = true } else p.sel = s
      if (this.fase === 'quieta' || this.fase === 'revela') { p.g.position.y = 0.5 + p.sel * 0.42; p.g.scale.setScalar(1 + (p.luz < 1 ? Math.sin(p.luz * Math.PI) * 0.17 : 0)) }
    })
    return sigue
  }
  private pintar() {
    if (perdido || !this.vivo) return
    const { r, escena, luz } = abrir(), k = this.lienzo.width / this.w, W = this.lienzo.width, H = this.lienzo.height
    if (W > w0 || H > h0) { w0 = Math.max(w0, W); h0 = Math.max(h0, H); r.setSize(w0, h0, false) }
    const c = new T.Color()
    for (const [i, p] of this.ps.entries()) {
      const fallo = p.visto.r === 'fallo', crit = p.visto.r === 'critico' && p.visto.dado.valor !== null, ap = fallo ? 1 - p.luz * 0.62 : 1
      for (const m of p.m.material) { m.color.setScalar(ap); m.emissive.set(crit ? 0xffa31a : 0x000000); m.emissiveIntensity = crit ? p.luz * 0.16 + (p.luz < 1 ? Math.sin(p.luz * Math.PI) * 0.8 : 0) : 0 }
      p.aro.position.set(p.g.position.x, 0.015, p.g.position.z)
      const u = p.aro.material.uniforms, s = this.elegidos.has(i)
      u.c.value.copy(c.set(s ? 0x8fe0ff : COLOR[p.visto.r])); u.k.value = s ? 1.3 : p.luz * (crit ? 1.25 : fallo ? 0 : 0.6); u.dest.value = s ? 1 : crit ? 0.7 : 0
    }
    luz.shadow.camera.left = -this.W / 2 - 1; luz.shadow.camera.right = this.W / 2 + 1; luz.shadow.camera.top = this.D / 2 + 2.5; luz.shadow.camera.bottom = -this.D / 2 - 2.5; luz.shadow.camera.near = 1; luz.shadow.camera.far = 24; luz.shadow.camera.updateProjectionMatrix()
    escena.add(this.grupo)
    r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.setScissorTest(true); r.clear(); r.render(escena, this.cam)
    escena.remove(this.grupo)
    void k
    this.x.clearRect(0, 0, W, H)
    this.x.drawImage(r.domElement, 0, h0 - H, W, H, 0, 0, W, H)
  }
  dispose() { this.vivo = false; cancelAnimationFrame(this.id); clearTimeout(this.seguro); this.ps.forEach((p) => this.quitar(p)); this.ps = [] }
}
