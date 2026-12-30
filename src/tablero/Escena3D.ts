import * as T from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { Animacion } from '../motor/animaciones'
import { dentro, radioPeana, type Punto } from '../motor/geometria'
import { agenteDe, controlDe, type Partida, type Unidad } from '../motor/partida'
import type { Mascara, Primitiva } from '../motor/proyecciones'
import { temaDe } from '../ui/emblemas'
import { Capas3D, V3 } from './capas3d'
import { Efectos3D, ESTILO } from './efectos3d'
import { ALTURA, construirPieza, crearMateriales, uvMundo, type Materiales } from './terreno3d'

export interface Toque { punto: Punto; unidad: string | null; pieza: string | null; objetivo: string | null }
export interface Oyentes {
  onToque(t: Toque): void
  onCursor(p: Punto | null, unidad: string | null): void
  /** Devuelve qué se puede arrastrar desde ese toque, o null para que se mueva la cámara */
  agarrable(t: Toque): { tipo: 'u' | 'z' | 'o'; id: string } | null
  onArrastre(a: { tipo: 'u' | 'z' | 'o'; id: string }, p: Punto): void
  onPerdido(): void
}
interface Ficha3D {
  id: string; g: T.Group; cuerpo: T.Group; cara: T.MeshStandardMaterial; aro: T.MeshStandardMaterial; gema: T.Mesh; gemaMat: T.MeshStandardMaterial; vida: T.Mesh; vidaMat: T.MeshBasicMaterial; halo: T.Mesh; veneno: T.Mesh
  r: number; heridas: number; destino: T.Vector3; ruta: { pts: T.Vector3[]; t: number; dura: number } | null; golpe: number; destello: number; caida: number; alza: number; alzaMeta: number; giro: number; activa: boolean
}
const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const GROSOR = 0.3

export class Escena3D {
  private r: T.WebGLRenderer
  readonly escena = new T.Scene()
  private camara = new T.PerspectiveCamera(32, 1, 1, 160)
  private mando: MapControls
  private compositor: EffectComposer | null = null
  private capas = new Capas3D()
  private fx: Efectos3D
  private mats: Materiales
  private cargador = new T.TextureLoader()
  private fichas = new Map<string, Ficha3D>()
  private terreno = new T.Group(); private objetivos = new T.Group(); private marcadores = new T.Group()
  private firmaTerreno = ''; private firmaObjetivos = ''; private firmaMarcadores = ''
  private suelo: T.Mesh; private sueloId = ''
  private sol: T.DirectionalLight; private destelloLuz = new T.PointLight(0xffb060, 0, 14, 1.6); private braseros: T.PointLight[] = []
  private reloj = new T.Clock(); private id = 0; private sucio = true; private ultimo = 0; private tiempo = 0
  private rayo = new T.Raycaster(); private plano = new T.Plane(new T.Vector3(0, 1, 0), 0)
  private p: Partida | null = null
  private escala = { value: 600 }
  private pendientes: { cuando: number; haz: () => void }[] = []
  private trazos: { m: T.Mesh; de: T.Vector3; a: T.Vector3; t: number; dura: number; arco: number; fin: () => void }[] = []
  private anillos: { m: T.Mesh; t: number; dura: number; r: number }[] = []
  private vuelo: { desde: T.Vector3; hasta: T.Vector3; camDe: T.Vector3; camA: T.Vector3; t: number } | null = null
  private cuadro = performance.now()
  /** Nadie la está viendo: pestaña oculta, ventana tapada o panel cerrado */
  private get dormida() { return document.hidden || performance.now() - this.cuadro > 900 }
  private etiquetas: { el: HTMLElement; p: T.Vector3; /** Tamaño en pulgadas del tablero, para los números que acompañan a cada ficha */ mide?: number }[] = []
  private caras = new Map<string, T.Texture>()
  private geos = new Map<string, T.BufferGeometry>()
  private vertical = false
  /** Vista de conjunto en uso; null cuando la persona ha movido la cámara a su gusto */
  private encuadre: 'inclinada' | 'cenital' | null = 'inclinada'
  private alta: boolean
  /** Parte de la resolución que se conserva, y fotogramas medidos en movimiento */
  private rebaja = 1; private medidos = 0; private suma = 0
  private temblor = 0
  private ro: ResizeObserver

  constructor(private lienzo: HTMLCanvasElement, private rotulos: HTMLElement, private oye: Oyentes, private nivel: 'alta' | 'media' | 'baja', /** Baja la resolución sola si los fotogramas tardan */ private adapta: boolean, /** Bando que se ve en el lado cercano cuando el tablero va en vertical */ private frente: 0 | 1 = 0) {
    const alta = (this.alta = nivel === 'alta')
    this.r = new T.WebGLRenderer({ canvas: lienzo, antialias: nivel !== 'baja', powerPreference: nivel === 'baja' ? 'default' : 'high-performance' })
    this.r.toneMapping = T.ACESFilmicToneMapping
    this.r.toneMappingExposure = 1.05
    this.r.shadowMap.enabled = nivel !== 'baja'
    // PCFSoft deja objetos sin dibujar en esta versión de three (desajuste de muestreador): PCF normal no.
    this.r.shadowMap.type = T.PCFShadowMap
    this.r.shadowMap.autoUpdate = false
    const pm = new T.PMREMGenerator(this.r)
    this.escena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    this.escena.environmentIntensity = 0.85
    pm.dispose()
    this.escena.background = new T.Color(0x0b0c0e)
    this.escena.fog = new T.Fog(0x0b0c0e, 48, 110)
    this.mats = crearMateriales(this.cargador, Math.min(nivel === 'baja' ? 1 : 8, this.r.capabilities.getMaxAnisotropy()))
    // Luz de ventanal: cálida y rasante; el relleno frío evita sombras ilegibles.
    this.escena.add(new T.HemisphereLight(0xa9bccd, 0x4a3828, 0.8))
    this.sol = new T.DirectionalLight(0xffdfae, 2.4)
    this.sol.position.set(-13, 21, -11)
    this.sol.castShadow = nivel !== 'baja'
    this.sol.shadow.mapSize.setScalar(alta ? 2048 : 1024)
    Object.assign(this.sol.shadow.camera, { left: -19, right: 19, top: 17, bottom: -17, near: 2, far: 60 })
    this.sol.shadow.bias = -0.0006; this.sol.shadow.normalBias = 0.03; this.sol.shadow.radius = 4
    this.escena.add(this.sol, this.destelloLuz)
    this.suelo = new T.Mesh(new T.PlaneGeometry(30, 22).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0xc4bbad, roughness: 0.92, metalness: 0 }))
    this.suelo.receiveShadow = true
    this.escena.add(this.suelo, this.terreno, this.objetivos, this.marcadores, this.capas.grupo)
    this.mesa()
    this.fx = new Efectos3D(this.escala)
    this.escena.add(this.fx.puntos)
    this.mando = new MapControls(this.camara, lienzo)
    Object.assign(this.mando, { enableDamping: true, dampingFactor: 0.12, minDistance: 11, maxDistance: 74, maxPolarAngle: 1.22, screenSpacePanning: false, zoomToCursor: true })
    this.mando.addEventListener('change', () => { const t = this.mando.target; t.x = T.MathUtils.clamp(t.x, -15, 15); t.z = T.MathUtils.clamp(t.z, -11, 11); t.y = 0; this.sucio = true })
    this.mando.addEventListener('start', () => { this.vuelo = null; this.encuadre = null })
    this.ro = new ResizeObserver(() => this.medir())
    this.ro.observe(lienzo.parentElement!)
    this.medir()
    this.vista('inclinada', true)
    this.escuchar()
    lienzo.addEventListener('webglcontextlost', this.perdido)
    const gira = () => { this.id = requestAnimationFrame(gira); this.paso() }
    gira()
  }

  /** Marco de hierro, zócalo y braseros: la mesa donde descansa el campo de batalla. */
  private mesa() {
    const pon = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => { const k = new T.Mesh(g.type === 'BoxGeometry' ? uvMundo(g) : g, m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; this.escena.add(k); return k }
    pon(new T.BoxGeometry(30, 1, 22), this.mats.oscuro, 0, -0.52, 0)
    for (const s of [-1, 1]) { pon(new T.BoxGeometry(32, 0.8, 1), this.mats.metal, 0, -0.18, s * 11.5); pon(new T.BoxGeometry(1, 0.8, 22), this.mats.metal, s * 15.5, -0.18, 0); pon(new T.BoxGeometry(30.2, 0.1, 0.16), this.mats.laton, 0, 0.24, s * 11.12); pon(new T.BoxGeometry(0.16, 0.1, 22.2), this.mats.laton, s * 15.12, 0.24, 0) }
    for (let i = 0; i < 15; i++) for (const s of [-1, 1]) pon(new T.SphereGeometry(0.13, 10, 6), this.mats.laton, -14 + i * 2, 0.22, s * 11.6)
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      pon(new T.CylinderGeometry(1.05, 1.3, 1.1, 8), this.mats.oscuro, a * 15.5, 0, b * 11.5)
      pon(new T.CylinderGeometry(0.8, 0.5, 0.55, 8, 1, true), this.mats.laton, a * 15.5, 0.8, b * 11.5)
      for (let i = 0; i < 9; i++) { const g = i * 2.4, q = Math.sqrt(i / 9) * 0.55, brasa = pon(new T.DodecahedronGeometry(0.2, 0), new T.MeshBasicMaterial({ color: i % 3 ? 0xd9480f : 0xffa040 }), a * 15.5 + Math.cos(g) * q, 0.98, b * 11.5 + Math.sin(g) * q); brasa.castShadow = false; brasa.rotation.set(g, g * 2, 0) }
      if (this.alta) { const l = new T.PointLight(0xff8a3c, 6, 11, 1.7); l.position.set(a * 15.2, 1.9, b * 11.2); this.escena.add(l); this.braseros.push(l) }
    }
    const fondo = new T.Mesh(new T.CircleGeometry(80, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95 }))
    fondo.position.y = -1.04; fondo.receiveShadow = true
    this.escena.add(fondo)
  }
  private medir() {
    const c = this.lienzo.parentElement!, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight), k = Math.min({ alta: 2, media: 1.5, baja: 1 }[this.nivel], devicePixelRatio) * this.rebaja, v = w / h < 0.9
    this.r.setPixelRatio(k)
    this.r.setSize(w, h, false)
    this.camara.aspect = w / h
    this.camara.updateProjectionMatrix()
    this.escala.value = (h * k) / (2 * Math.tan((this.camara.fov * Math.PI) / 360))
    if (this.alta) {
      this.compositor?.dispose()
      const rt = new T.WebGLRenderTarget(w * k, h * k, { type: T.HalfFloatType, samples: 4 })
      this.compositor = new EffectComposer(this.r, rt)
      this.compositor.addPass(new RenderPass(this.escena, this.camara))
      this.compositor.addPass(new UnrealBloomPass(new T.Vector2(w, h), 0.2, 0.5, 0.92))
      this.compositor.addPass(new OutputPass())
    }
    if (v !== this.vertical) { this.vertical = v; this.encuadre = 'inclinada' }
    // El hueco del tablero cambia con el panel de acciones: la vista de conjunto se vuelve a ajustar.
    if (this.mando && this.encuadre) this.vista(this.encuadre, true)
    // Cambiar el tamaño borra el lienzo: se repinta en el mismo instante para que no parpadee.
    if (this.mando) this.pintar()
  }
  /** Coloca la cámara para que quepa el tablero entero. */
  vista(modo: 'inclinada' | 'cenital' | 'girar', ya = false) {
    this.encuadre = modo === 'girar' ? null : modo
    const az = modo === 'girar' ? this.mando.getAzimuthalAngle() + Math.PI / 2 : this.vertical ? (this.frente ? Math.PI / 2 : -Math.PI / 2) : 0, polar = modo === 'cenital' ? 0.02 : modo === 'girar' ? this.mando.getPolarAngle() : 0.66
    const tumbada = Math.abs(Math.sin(az)) > 0.7, an = (tumbada ? 24 : 32) / 2, al = ((tumbada ? 32 : 24) * Math.cos(polar)) / 2, f = Math.tan((this.camara.fov * Math.PI) / 360)
    const d = Math.max(al / f, an / (f * this.camara.aspect)) * 1.02 + (modo === 'cenital' ? 0 : 5.5)
    this.volar(new T.Vector3(0, 0, 0), new T.Vector3(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)).multiplyScalar(d), ya)
  }
  private volar(hasta: T.Vector3, camA: T.Vector3, ya = false) {
    if (ya || this.dormida) { this.mando.target.copy(hasta); this.camara.position.copy(camA); this.mando.update(); this.vuelo = null; this.sucio = true; return }
    this.vuelo = { desde: this.mando.target.clone(), hasta, camDe: this.camara.position.clone(), camA, t: 0 }
  }
  acercar(k: number) { this.encuadre = null; const t = this.mando.target; this.volar(t.clone(), t.clone().add(this.camara.position.clone().sub(t).multiplyScalar(1 / k).clampLength(12, 72))) }
  desplazar(dx: number, dz: number) { this.encuadre = null; const az = this.mando.getAzimuthalAngle(), v = new T.Vector3(dx * Math.cos(az) + dz * Math.sin(az), 0, dz * Math.cos(az) - dx * Math.sin(az)); this.mando.target.add(v); this.camara.position.add(v); this.mando.update(); this.sucio = true }
  enfocar(id: string, cerca = 0) {
    const f = this.fichas.get(id)
    if (!f) return
    this.encuadre = null
    const t = f.destino.clone().setY(0), v = this.camara.position.clone().sub(this.mando.target)
    if (cerca) v.setLength(Math.min(v.length(), cerca))
    this.volar(t, t.clone().add(v))
  }

  /* ───────── fichas ───────── */
  ponerCara(clave: string, img: CanvasImageSource) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const x = c.getContext('2d')!
    x.beginPath(); x.arc(128, 128, 128, 0, 7); x.clip()
    x.drawImage(img, 0, 0, 256, 256)
    const t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
    this.caras.get(clave)?.dispose()
    this.caras.set(clave, t)
    if (this.p) for (const u of this.p.unidades) if (`${this.p.equipos[u.lado].id}/${u.agente}` === clave) { const f = this.fichas.get(u.id); if (f) { f.cara.map = t; f.cara.needsUpdate = true } }
    this.sucio = true
  }
  private geo(k: string, f: () => T.BufferGeometry) { let g = this.geos.get(k); if (!g) this.geos.set(k, (g = f())); return g }
  private altura(x: number, y: number) { const z = this.p?.terreno.find((q) => ['plataforma', 'contenedor'].includes(q.tipo) && dentro({ x, y }, q)); return z ? ALTURA[z.tipo] : 0 }
  private nueva(p: Partida, u: Unidad): Ficha3D {
    const a = agenteDe(p, u), r = radioPeana(a.peana), t = temaDe(p.equipos[u.lado].familia), g = new T.Group(), cuerpo = new T.Group(), k = r.toFixed(3)
    // Medallón: canto torneado, aro metálico con el tono del bando y el retrato hundido en su centro.
    const aro = new T.MeshStandardMaterial({ color: t.acento, roughness: 0.32, metalness: 0.55, emissive: t.acento, emissiveIntensity: 0.12 }), cara = new T.MeshStandardMaterial({ color: 0xffffff, map: this.caras.get(`${p.equipos[u.lado].id}/${u.agente}`) ?? null, roughness: 0.55, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 })
    const canto = new T.Mesh(this.geo(`c${k}`, () => new T.LatheGeometry([[0, 0], [r * 0.96, 0], [r, 0.05], [r, GROSOR * 0.55], [r * 0.95, GROSOR * 0.62]].map(([x, y]) => new T.Vector2(x, y)), 40)), this.mats.oscuro)
    const anillo = new T.Mesh(this.geo(`a${k}`, () => new T.LatheGeometry([[r * 0.95, GROSOR * 0.6], [r * 0.99, GROSOR * 0.82], [r * 0.93, GROSOR * 1.08], [r * 0.83, GROSOR * 1.08], [r * 0.79, GROSOR * 0.9]].map(([x, y]) => new T.Vector2(x, y)), 40)), aro)
    const disco = new T.Mesh(this.geo(`d${k}`, () => new T.CircleGeometry(r * 0.82, 40).rotateX(-Math.PI / 2)), cara)
    disco.position.y = GROSOR * 0.93
    const gemaMat = new T.MeshStandardMaterial({ color: 0x223, roughness: 0.25, metalness: 0.2, emissiveIntensity: 1.3 }), gema = new T.Mesh(this.geo('g', () => new T.OctahedronGeometry(0.17)), gemaMat)
    gema.position.set(-r * 0.78, GROSOR + 0.2, -r * 0.78)
    const vidaMat = new T.MeshBasicMaterial({ color: 0x9ccc72, transparent: true }), vida = new T.Mesh(new T.BufferGeometry(), vidaMat)
    const vacia = new T.Mesh(this.geo(`v${k}`, () => new T.RingGeometry(r * 1.04, r * 1.22, 48).rotateX(-Math.PI / 2)), new T.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.75 }))
    vacia.position.y = vida.position.y = 0.05; vida.position.y = 0.06
    const halo = new T.Mesh(this.geo(`h${k}`, () => new T.RingGeometry(r * 1.28, r * 1.5, 48).rotateX(-Math.PI / 2)), new T.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }))
    halo.position.y = 0.07
    const veneno = new T.Mesh(this.geo('p', () => new T.IcosahedronGeometry(0.15, 0)), new T.MeshStandardMaterial({ color: 0x9fc23a, emissive: 0x6f9a12, emissiveIntensity: 0.8, roughness: 0.4 }))
    veneno.position.set(r * 0.78, GROSOR + 0.16, -r * 0.78)
    const tacto = new T.Mesh(this.geo(`t${k}`, () => new T.CylinderGeometry(Math.max(0.85, r + 0.15), Math.max(0.85, r + 0.15), 0.7, 12)), new T.MeshBasicMaterial({ visible: false }))
    tacto.userData.unidad = u.id
    for (const m of [canto, anillo, gema]) m.castShadow = true
    for (const m of [canto, anillo, disco]) m.receiveShadow = true
    cuerpo.add(canto, anillo, disco, gema, veneno)
    g.add(cuerpo, vacia, vida, halo, tacto)
    this.escena.add(g)
    const f: Ficha3D = { id: u.id, g, cuerpo, cara, aro, gema, gemaMat, vida, vidaMat, halo, veneno, r, heridas: -1, destino: new T.Vector3(), ruta: null, golpe: 0, destello: 0, caida: u.caida ? 1 : 0, alza: 0, alzaMeta: 0, giro: 0, activa: false }
    this.fichas.set(u.id, f)
    return f
  }
  private pintarVida(f: Ficha3D, n: number, max: number) {
    if (f.heridas === n) return
    f.heridas = n
    f.vida.geometry.dispose()
    f.vida.geometry = new T.RingGeometry(f.r * 1.06, f.r * 1.2, 48, 1, Math.PI / 2, Math.max(0.001, (n / max) * Math.PI * 2)).rotateX(-Math.PI / 2)
    f.vidaMat.color.set(n < max / 2 ? 0xef6a4d : n < max ? 0xe9c25a : 0x9ccc72)
  }
  sincronizar(p: Partida, o: { elegida: string | null; arrastre: { tipo: string; id: string; pos: Punto } | null; pieza: string | null }) {
    const antes = this.p
    this.p = p
    if (antes && antes.id !== p.id) { for (const f of this.fichas.values()) { this.escena.remove(f.g); f.vida.geometry.dispose(); for (const m of [f.cara, f.aro, f.gemaMat, f.vidaMat]) m.dispose() } this.fichas.clear(); this.pendientes = [] }
    if (this.sueloId !== p.suelo) {
      this.sueloId = p.suelo
      const m = this.suelo.material as T.MeshStandardMaterial, cargar = (n: string, color: boolean) => { const t = this.cargador.load(`./arte/${n}-${p.suelo}.webp`, () => { this.sucio = true }); if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
      m.map = cargar('t', true); m.normalMap = cargar('n', false); m.normalScale.set(1.1, 1.1); m.needsUpdate = true
    }
    const piezas = p.terreno.map((z) => (o.arrastre?.tipo === 'z' && o.arrastre.id === z.id ? { ...z, ...o.arrastre.pos } : z)), ft = JSON.stringify([piezas, o.pieza])
    if (ft !== this.firmaTerreno) {
      this.firmaTerreno = ft
      this.vaciar(this.terreno)
      for (const z of piezas) { const g = construirPieza(z, this.mats); g.position.copy(V3(z)); g.rotation.y = (-z.g * Math.PI) / 180; g.userData.pieza = z.id; if (z.id === o.pieza) { const k = new T.Mesh(new T.BoxGeometry(z.an + 0.5, 0.06, z.al + 0.5), new T.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.5 })); k.position.y = 0.05; g.add(k) } this.terreno.add(g) }
    }
    const objs = p.objetivos.map((x) => ({ ...x, ...(o.arrastre?.tipo === 'o' && o.arrastre.id === x.id ? o.arrastre.pos : {}), c: controlDe(p, x) })), fo = JSON.stringify(objs)
    if (fo !== this.firmaObjetivos) { this.firmaObjetivos = fo; this.vaciar(this.objetivos); objs.forEach((x, i) => this.objetivos.add(this.objetivo(p, x, i))) }
    const fm = JSON.stringify(p.marcadores)
    if (fm !== this.firmaMarcadores) { this.firmaMarcadores = fm; this.vaciar(this.marcadores); for (const m of p.marcadores) this.marcadores.add(this.marca(p, m)) }
    for (const u of p.unidades) {
      const f = this.fichas.get(u.id) ?? this.nueva(p, u), a = agenteDe(p, u), pos = o.arrastre?.tipo === 'u' && o.arrastre.id === u.id ? o.arrastre.pos : u.pos
      const visible = !!pos && (!u.caida || f.caida < 1)
      if (pos) { f.destino.copy(V3(pos, this.altura(pos.x, pos.y))); if (!f.g.visible || !f.ruta) { if (!f.ruta) f.g.position.copy(f.destino) } }
      f.g.visible = visible
      this.pintarVida(f, u.heridas, a.heridas)
      f.activa = p.activa?.unidad === u.id
      const usada = p.fase === 'tiroteo' && !u.lista && !f.activa
      f.cara.color.set(usada ? 0x6b6b6b : 0xffffff)
      f.aro.color.set(temaDe(p.equipos[u.lado].familia).acento).multiplyScalar(usada ? 0.4 : 1)
      f.gemaMat.color.set(u.orden === 'trabar' ? 0xff8a34 : 0x6f8aa0); f.gemaMat.emissive.set(u.orden === 'trabar' ? 0xd9530c : 0x22384c)
      f.veneno.visible = !!u.fichas.veneno
      const hm = f.halo.material as T.MeshBasicMaterial
      hm.color.set(f.activa ? 0xffe9b0 : temaDe(p.equipos[u.lado].familia).vivo)
      hm.opacity = f.activa ? 0.9 : o.elegida === u.id ? 0.55 : p.fase === 'tiroteo' && !p.activa && u.lista && u.lado === p.turno ? 0.2 : 0
      f.alzaMeta = f.activa ? 0.34 : o.elegida === u.id ? 0.2 : 0
      if (!u.caida && f.caida) { f.caida = 0; f.cuerpo.rotation.set(0, 0, 0); this.opacidad(f, 1) }
    }
    if (this.dormida) this.asentar()
    this.sombras()
  }
  private opacidad(f: Ficha3D, a: number) { for (const m of [f.cara, f.aro, f.gemaMat]) { m.transparent = a < 1; m.opacity = a } }
  /** Libera geometrías, materiales y texturas propias; los materiales compartidos del terreno se conservan. */
  private vaciar(g: T.Object3D) {
    const comunes = new Set<T.Material>(Object.values(this.mats))
    g.traverse((x) => {
      if (!(x instanceof T.Mesh || x instanceof T.Sprite)) return
      if (x instanceof T.Mesh) x.geometry.dispose()
      for (const m of [x.material].flat() as T.Material[]) { if (comunes.has(m)) continue; (m as T.MeshBasicMaterial).map?.dispose(); m.dispose() }
    })
    g.clear()
  }
  private sombras() { this.r.shadowMap.needsUpdate = true; this.sucio = true }
  private objetivo(p: Partida, x: { x: number; y: number; id: string; c: 0 | 1 | null; marca: 0 | 1 | null; portador: string | null }, i: number) {
    const g = new T.Group(), color = new T.Color(x.c === null ? 0xefe3c4 : temaDe(p.equipos[x.c].familia).acento)
    g.position.copy(V3(x, x.portador ? 0.9 : this.altura(x.x, x.y)))
    g.userData.objetivo = x.id
    if (x.portador) g.scale.setScalar(0.45)
    const base = new T.Mesh(new T.CylinderGeometry(0.72, 0.8, 0.16, 6), this.mats.oscuro), borde = new T.Mesh(new T.TorusGeometry(0.66, 0.05, 6, 6).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.3 }))
    base.position.y = 0.08; borde.position.y = 0.18; base.castShadow = base.receiveShadow = true
    const c = document.createElement('canvas'); c.width = c.height = 128
    const k = c.getContext('2d')!; k.fillStyle = `#${(x.marca === null ? new T.Color(0xefe3c4) : new T.Color(temaDe(p.equipos[x.marca].familia).vivo)).getHexString()}`; k.font = '700 92px "Saira Semi Condensed", sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(String(i + 1), 64, 70)
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
    const n = new T.Mesh(new T.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true }))
    n.position.y = 0.19; n.rotation.y = this.vertical ? (this.frente ? Math.PI / 2 : -Math.PI / 2) : 0
    // Haz de luz: se ve desde lejos quién domina cada objetivo.
    const haz = new T.Mesh(new T.CylinderGeometry(0.5, 0.62, 3.2, 20, 1, true).translate(0, 1.6, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { color: { value: color } }, vertexShader: 'varying float h; void main(){ h=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; uniform vec3 color; void main(){ gl_FragColor=vec4(color, pow(max(0.,1.-h),2.2)*.3); }' }))
    g.add(base, borde, n, haz)
    return g
  }
  private marca(p: Partida, m: Partida['marcadores'][number]) {
    const g = new T.Group(), color = temaDe(p.equipos[m.lado].familia).acento
    g.position.copy(V3(m, this.altura(m.x, m.y)))
    if (m.tipo === 'humo' || m.tipo === 'moscas') {
      const c = document.createElement('canvas'); c.width = c.height = 64
      const k = c.getContext('2d')!, d = k.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, '#ffffffcc'); d.addColorStop(1, '#ffffff00'); k.fillStyle = d; k.fillRect(0, 0, 64, 64)
      const t = new T.CanvasTexture(c)
      for (let i = 0; i < 11; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: t, color: m.tipo === 'humo' ? 0xb9bfc4 : 0x59641f, transparent: true, opacity: 0.42, depthWrite: false })), a = i * 2.4; s.position.set(Math.cos(a) * 0.55, 0.4 + (i % 4) * 0.42, Math.sin(a) * 0.55); s.scale.setScalar(1.2 + (i % 3) * 0.35); g.add(s) }
    } else {
      const k = new T.Mesh(new T.CylinderGeometry(0.36, 0.42, 0.22, 4), new T.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.35 })), l = new T.Mesh(new T.SphereGeometry(0.12, 10, 8), new T.MeshBasicMaterial({ color: m.tipo.startsWith('mina') ? 0xff4a30 : 0xffe2a0 }))
      k.position.y = 0.11; l.position.y = 0.27; k.castShadow = true
      g.add(k, l)
    }
    return g
  }
  proyectar(ps: Primitiva[], m: Mascara | null) {
    this.capas.despejar(this.p?.objetivos.filter((o) => !o.portador) ?? [])
    this.capas.poner(ps, m)
    this.etiquetas.forEach((e) => e.el.remove())
    this.etiquetas = ps.flatMap((x) => { if (x.t !== 'texto') return []; const el = document.createElement('span'); el.className = 'rotulo'; el.dataset.e = x.e; el.textContent = x.s; this.rotulos.append(el); return [{ el, p: V3(x, 0.4), mide: x.e === 'vida' ? 1.15 : undefined }] })
    this.sucio = true
  }

  /* ───────── animaciones ───────── */
  animar(xs: Animacion[]) {
    let espera = 0
    for (const x of xs) {
      if (x.t === 'disparo') { espera = this.disparar(x); continue }
      if (x.t === 'golpe') { const a = this.fichas.get(x.de), b = this.fichas.get(x.a); if (a && b) { const m = a.g.position.clone().lerp(b.g.position, 0.5).setY(0.6); this.fx.rafaga(m, this.alta ? 26 : 14, 4.5, 0xffd27a, 0.13, 0.4); this.fogonazo(m, 0xffc070, 30) } continue }
      const f = this.fichas.get(x.id)
      if (!f) continue
      if (x.t === 'mover') {
        const pts = x.ruta.map((q) => V3(q, this.altura(q.x, q.y))), l = pts.slice(1).reduce((s, q, i) => s + q.distanceTo(pts[i]), 0)
        if (!this.dormida && pts.length > 1 && l > 0.05) { f.ruta = { pts, t: 0, dura: Math.min(1.5, 0.28 + l * 0.11) }; f.g.position.copy(pts[0]) }
      } else if (x.t === 'dano') this.luego(espera, () => { f.golpe = 1; f.destello = 1; const q = f.g.position.clone().setY(0.6); this.fx.rafaga(q, this.alta ? 22 : 10, 3.4, 0xff6a3a, 0.12, 0.5); this.flotar(`−${x.n}`, q, 'dano'); if (x.n >= 5) this.temblor = Math.min(0.5, x.n * 0.05) })
      else if (x.t === 'curar') { this.flotar(`+${x.n}`, f.g.position.clone().setY(0.6), 'curar'); this.fx.rafaga(f.g.position.clone().setY(0.4), 14, 1.6, 0x9be07a, 0.12, 0.8, 1.5) }
      else if (x.t === 'caer') this.luego(espera + 0.12, () => { f.g.visible = true; f.caida = 0.001; this.fx.rafaga(f.g.position.clone().setY(0.3), 26, 2.6, 0xc8b89a, 0.2, 0.9, -3) })
      else if (x.t === 'orden') f.giro = 1
      else if (x.t === 'activar') { this.anillo(f.g.position, 0xffe2a0, 1.9, 0.6); this.fx.rafaga(f.g.position.clone().setY(0.3), 10, 1.4, 0xffd98a, 0.1, 0.7, 1) }
    }
    this.sucio = true
  }
  private luego(s: number, haz: () => void) { if (this.dormida || s <= 0) haz(); else this.pendientes.push({ cuando: this.tiempo + s, haz }) }
  private fogonazo(p: T.Vector3, color: number, fuerza: number) { this.destelloLuz.position.copy(p).setY(1.4); this.destelloLuz.color.set(color); this.destelloLuz.intensity = fuerza }
  private anillo(p: T.Vector3, color: number, r: number, dura: number) { const m = new T.Mesh(new T.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); m.position.copy(p).setY(p.y + 0.09); this.escena.add(m); this.anillos.push({ m, t: 0, dura, r }) }
  /** Lanza el proyectil y devuelve cuánto tarda en llegar, para sincronizar el daño. */
  private disparar(x: Extract<Animacion, { t: 'disparo' }>): number {
    const a = this.fichas.get(x.de), b = this.fichas.get(x.a), e = ESTILO[x.estilo]
    if (!a || !b || this.dormida) return 0
    const de = a.g.position.clone().setY(a.g.position.y + 0.62), hasta = b.g.position.clone().setY(b.g.position.y + 0.45), dir = hasta.clone().sub(de).normalize()
    if (x.estilo === 'fuego') {
      const l = de.distanceTo(hasta)
      for (let k = 0; k < 14; k++) this.luego(k * 0.035, () => { for (let q = 0; q < (this.alta ? 7 : 4); q++) this.fx.soltar(de.clone(), dir.clone().multiplyScalar(l / 0.42).add(new T.Vector3((Math.random() - 0.5) * 3.4, Math.random() * 1.6, (Math.random() - 0.5) * 3.4)), q % 3 ? 0xff7a1f : 0xffd27a, 0.34 + Math.random() * 0.5, 0.36 + Math.random() * 0.22, 0); this.fogonazo(hasta, 0xff7a26, 34) })
      return 0.55
    }
    for (let k = 0; k < e.tiros; k++) this.luego(k * 0.085, () => {
      const m = new T.Mesh(new T.CapsuleGeometry(e.grueso, x.estilo === 'explosion' ? 0.05 : x.estilo === 'laser' ? 1.6 : 0.5, 4, 8).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: e.trazo, transparent: true, blending: T.AdditiveBlending }))
      const jit = new T.Vector3((Math.random() - 0.5) * 0.35, 0, (Math.random() - 0.5) * 0.35), fin = hasta.clone().add(jit)
      m.position.copy(de); m.lookAt(fin); this.escena.add(m)
      this.fx.rafaga(de.clone().addScaledVector(dir, 0.4), 5, 2, e.trazo, 0.2, 0.14, 0)
      this.fogonazo(de, e.trazo, 26)
      this.trazos.push({ m, de: de.clone(), a: fin, t: 0, dura: e.vuelo * (0.6 + de.distanceTo(fin) / 14), arco: x.estilo === 'explosion' ? 2.6 : 0, fin: () => {
        if (x.estilo === 'explosion') { this.fx.rafaga(fin, this.alta ? 70 : 34, 7, 0xff9a3c, 0.4, 0.7, -6); this.fx.rafaga(fin, 20, 2.4, 0xffe2a8, 0.7, 0.35, 0); this.anillo(b.g.position, 0xffa040, b.r + Math.max(1, x.radio), 0.5); this.fogonazo(fin, 0xffa040, 90); this.temblor = 0.45 } else { this.fx.rafaga(fin, this.alta ? 12 : 6, 3, e.impacto, 0.14, 0.32); this.fogonazo(fin, e.impacto, 22) }
      } })
    })
    return (e.tiros - 1) * 0.085 + e.vuelo * (0.6 + de.distanceTo(hasta) / 14)
  }
  private flotar(s: string, p: T.Vector3, clase: string) {
    const el = document.createElement('span')
    el.className = `flota ${clase}`; el.textContent = s
    this.rotulos.append(el)
    const e = { el, p }
    this.etiquetas.push(e); this.sucio = true
    setTimeout(() => { el.remove(); this.etiquetas = this.etiquetas.filter((x) => x !== e) }, 1500)
  }
  /** Lleva todo a su estado final sin animar (pestaña oculta o movimiento reducido). */
  private asentar() { for (const f of this.fichas.values()) { f.ruta = null; f.g.position.copy(f.destino); f.alza = f.alzaMeta; f.golpe = f.destello = f.giro = 0; const caido = this.p?.unidades.find((u) => u.id === f.id)?.caida; if (caido) { f.caida = 1; f.g.visible = false } } }

  /** Quita de golpe proyectiles, ondas y destellos a medias. */
  private apagarEfectos() {
    this.pendientes = []
    for (const x of [...this.trazos, ...this.anillos]) { this.escena.remove(x.m); x.m.geometry.dispose(); (x.m.material as T.Material).dispose() }
    this.trazos = []; this.anillos = []; this.destelloLuz.intensity = 0; this.temblor = 0
  }
  private paso() {
    // Tras una pausa larga (pestaña tapada) no se arrastran animaciones viejas: se salta al estado final.
    const real = this.reloj.getDelta(), dt = Math.min(0.12, real)
    this.cuadro = performance.now()
    if (real > 0.9) { this.asentar(); this.apagarEfectos(); this.sombras() }
    this.tiempo += dt
    let vivo = false
    if (this.pendientes.length) { const ya = this.pendientes.filter((x) => x.cuando <= this.tiempo); this.pendientes = this.pendientes.filter((x) => x.cuando > this.tiempo); ya.forEach((x) => x.haz()); vivo = true }
    for (const f of this.fichas.values()) {
      let mueve = false
      if (f.ruta) {
        f.ruta.t = Math.min(1, f.ruta.t + dt / f.ruta.dura)
        const { pts } = f.ruta, ls = pts.slice(1).map((q, i) => q.distanceTo(pts[i])), tot = ls.reduce((a, b) => a + b, 0) || 1
        let d = suave(f.ruta.t) * tot, i = 0
        while (i < ls.length - 1 && d > ls[i]) d -= ls[i++]
        f.g.position.lerpVectors(pts[i], pts[i + 1], Math.min(1, d / (ls[i] || 1)))
        // Al cambiar de altura, un pequeño salto en vez de atravesar el borde.
        f.g.position.y += Math.sin(f.ruta.t * Math.PI) * (0.16 + Math.abs(pts[0].y - pts[pts.length - 1].y) * 0.5)
        if (f.ruta.t >= 1) { f.ruta = null; f.g.position.copy(f.destino); this.fx.rafaga(f.destino.clone().setY(f.destino.y + 0.05), 6, 1, 0x8a7a60, 0.16, 0.45, -2) }
        mueve = true
      }
      if (Math.abs(f.alza - f.alzaMeta) > 0.002) { f.alza += (f.alzaMeta - f.alza) * Math.min(1, dt * 11); mueve = true }
      f.cuerpo.position.set(f.golpe ? Math.sin(this.tiempo * 70) * 0.13 * f.golpe : 0, f.alza + (f.activa && this.alta ? Math.sin(this.tiempo * 2.4) * 0.035 : 0), 0)
      if (f.golpe) { f.golpe = Math.max(0, f.golpe - dt * 3.2); mueve = true }
      if (f.destello || f.cara.emissiveIntensity) { f.destello = Math.max(0, f.destello - dt * 3); f.cara.emissive.set(0xff3a1a); f.cara.emissiveIntensity = f.destello * 0.9; mueve = true }
      if (f.giro) { f.giro = Math.max(0, f.giro - dt * 2.4); f.cuerpo.rotation.y = suave(1 - f.giro) * Math.PI * 2; if (!f.giro) f.cuerpo.rotation.y = 0; mueve = true }
      if (f.caida > 0 && f.caida < 1) { f.caida = Math.min(1, f.caida + dt * 1.15); const k = suave(f.caida); f.cuerpo.rotation.z = -k * 1.35; f.cuerpo.position.y = Math.sin(k * Math.PI) * 0.5; this.opacidad(f, 1 - Math.max(0, k - 0.55) / 0.45); if (f.caida >= 1) f.g.visible = false; mueve = true }
      if (f.activa) { (f.halo.material as T.MeshBasicMaterial).opacity = 0.62 + Math.sin(this.tiempo * 4) * 0.3; if (this.alta) vivo = true }
      if (mueve) { vivo = true; this.r.shadowMap.needsUpdate = true }
    }
    for (const x of this.trazos) { x.t = Math.min(1, x.t + dt / x.dura); x.m.position.lerpVectors(x.de, x.a, x.t); x.m.position.y += Math.sin(x.t * Math.PI) * x.arco; if (x.t >= 1) { this.escena.remove(x.m); x.m.geometry.dispose(); (x.m.material as T.Material).dispose(); x.fin() } vivo = true }
    this.trazos = this.trazos.filter((x) => x.t < 1)
    for (const x of this.anillos) { x.t += dt / x.dura; const k = 1 - Math.pow(1 - Math.min(1, x.t), 3); x.m.scale.setScalar(0.3 + k * x.r); (x.m.material as T.MeshBasicMaterial).opacity = 1 - k; if (x.t >= 1) { this.escena.remove(x.m); x.m.geometry.dispose(); (x.m.material as T.Material).dispose() } vivo = true }
    this.anillos = this.anillos.filter((x) => x.t < 1)
    if (this.destelloLuz.intensity > 0.1) { this.destelloLuz.intensity *= Math.pow(0.0006, dt); vivo = true } else this.destelloLuz.intensity = 0
    if (this.fx.vivas) { this.fx.avanzar(dt); vivo = true }
    if (this.vuelo) { const v = this.vuelo; v.t = Math.min(1, v.t + dt / 0.55); const k = suave(v.t); this.mando.target.lerpVectors(v.desde, v.hasta, k); this.camara.position.lerpVectors(v.camDe, v.camA, k); if (v.t >= 1) this.vuelo = null; vivo = true }
    if (this.mando.update(dt)) vivo = true
    // En reposo se dibuja a ritmo bajo; sin nada que mover, no se dibuja.
    const ambiente = (this.alta || this.capas.anima) && this.tiempo - this.ultimo > (this.capas.anima ? 0.022 : 0.045)
    if (vivo || this.sucio || ambiente) this.pintar()
    if (this.adapta && vivo && real < 0.5) this.vigilar(real)
  }
  /** Si en movimiento no se llega a unos 28 fotogramas por segundo, se dibuja con menos puntos. */
  private vigilar(real: number) {
    this.suma += real
    if (++this.medidos < 45) return
    const media = this.suma / this.medidos
    this.medidos = this.suma = 0
    if (media > 0.036 && this.rebaja > 0.5) { this.rebaja = Math.max(0.5, this.rebaja * 0.8); this.medir() }
  }
  pintar() {
    this.sucio = false; this.ultimo = this.tiempo
    this.capas.tiempo.value = this.tiempo
    this.braseros.forEach((l, i) => { l.intensity = 5.6 + Math.sin(this.tiempo * 7 + i * 2) * 0.8 + Math.sin(this.tiempo * 17 + i) * 0.6 })
    const t = this.temblor, off = t > 0.01 ? new T.Vector3((Math.random() - 0.5) * t, (Math.random() - 0.5) * t, (Math.random() - 0.5) * t) : null
    if (off) { this.camara.position.add(off); this.temblor *= 0.86; this.sucio = true }
    if (this.compositor) this.compositor.render(); else this.r.render(this.escena, this.camara)
    if (off) this.camara.position.sub(off)
    const w = this.lienzo.clientWidth, h = this.lienzo.clientHeight, v = new T.Vector3()
    for (const e of this.etiquetas) { if (e.mide) e.el.style.fontSize = `${Math.max(12, Math.min(44, (e.mide * h) / (2 * Math.tan((this.camara.fov * Math.PI) / 360) * this.camara.position.distanceTo(e.p)))).toFixed(1)}px`; v.copy(e.p).project(this.camara); e.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`; e.el.hidden = v.z > 1 }
  }

  /* ───────── entrada ───────── */
  private apuntar(e: { clientX: number; clientY: number }): Toque | null {
    const c = this.lienzo.getBoundingClientRect(), n = new T.Vector2(((e.clientX - c.left) / c.width) * 2 - 1, 1 - ((e.clientY - c.top) / c.height) * 2)
    // No depende de que se haya dibujado un fotograma desde el último cambio.
    this.camara.updateMatrixWorld()
    for (const f of this.fichas.values()) f.g.updateMatrixWorld()
    this.rayo.setFromCamera(n, this.camara)
    const q = new T.Vector3()
    if (!this.rayo.ray.intersectPlane(this.plano, q)) return null
    const sube = (o: T.Object3D | null, k: string): string | null => { for (; o; o = o.parent) if (o.userData[k]) return o.userData[k] as string; return null }
    const u = this.rayo.intersectObjects([...this.fichas.values()].filter((f) => f.g.visible).map((f) => f.g.children[f.g.children.length - 1]), false)[0]
    const z = this.rayo.intersectObjects(this.terreno.children, true)[0], o = this.rayo.intersectObjects(this.objetivos.children, true).find((i) => i.object.type === 'Mesh' && (i.object as T.Mesh).geometry.type !== 'BufferGeometry')
    // Sobre una plataforma, el punto se toma en su superficie.
    const pieza = z ? sube(z.object, 'pieza') : null, alta = pieza && this.p?.terreno.find((t) => t.id === pieza && ['plataforma', 'contenedor'].includes(t.tipo))
    if (alta && z.point.y > ALTURA[alta.tipo] - 0.2) q.copy(z.point)
    return { punto: { x: Math.round((q.x + 15) * 20) / 20, y: Math.round((q.z + 11) * 20) / 20 }, unidad: (u?.object.userData.unidad as string) ?? null, pieza, objetivo: o ? sube(o.object, 'objetivo') : null }
  }
  /** Si el sistema retira la tarjeta gráfica, la partida pasa a la vista plana. */
  private perdido = (e: Event) => { e.preventDefault(); if (!this.cerrada) this.oye.onPerdido() }
  private cerrada = false
  private quitarEscuchas = () => {}
  private escuchar() {
    const c = this.lienzo
    let inicio: { x: number; y: number; t: Toque; agarra: ReturnType<Oyentes['agarrable']>; movido: boolean } | null = null, dedos = 0
    const baja = (e: PointerEvent) => { dedos++; const t = this.apuntar(e); if (e.button || !t || dedos > 1) { inicio = null; return } const agarra = this.oye.agarrable(t); if (agarra) { this.mando.enabled = false; c.setPointerCapture(e.pointerId) } inicio = { x: e.clientX, y: e.clientY, t, agarra, movido: false } }
    const mueve = (e: PointerEvent) => {
      if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 7) inicio.movido = true
      const t = this.apuntar(e)
      if (inicio?.agarra) { if (inicio.movido && t) this.oye.onArrastre(inicio.agarra, t.punto); return }
      if (e.pointerType === 'mouse' && !e.buttons) { this.oye.onCursor(t?.punto ?? null, t?.unidad ?? null); c.style.cursor = t?.unidad ? 'pointer' : '' }
    }
    const sube = () => { dedos = Math.max(0, dedos - 1); const i = inicio; inicio = null; this.mando.enabled = true; if (!i) return; if (i.agarra && i.movido) this.oye.onArrastre(i.agarra, { x: NaN, y: NaN }); else if (!i.movido) this.oye.onToque(i.t) }
    const cancela = () => { dedos = 0; inicio = null; this.mando.enabled = true }, sale = () => this.oye.onCursor(null, null)
    c.addEventListener('pointerdown', baja, { capture: true }); c.addEventListener('pointermove', mueve); c.addEventListener('pointerup', sube); c.addEventListener('pointercancel', cancela); c.addEventListener('pointerleave', sale)
    this.quitarEscuchas = () => { c.removeEventListener('pointerdown', baja, { capture: true }); c.removeEventListener('pointermove', mueve); c.removeEventListener('pointerup', sube); c.removeEventListener('pointercancel', cancela); c.removeEventListener('pointerleave', sale) }
  }
  /** Punto de pantalla de una posición del tablero: lo usan el tutorial y las pruebas. */
  enPantalla(q: Punto): { x: number; y: number } { const v = V3(q, 0.1).project(this.camara), c = this.lienzo.getBoundingClientRect(); return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height } }
  dispose() {
    this.cerrada = true
    this.lienzo.removeEventListener('webglcontextlost', this.perdido)
    cancelAnimationFrame(this.id)
    this.quitarEscuchas()
    this.ro.disconnect(); this.mando.dispose(); this.capas.limpiar(); this.fx.dispose(); this.compositor?.dispose()
    this.escena.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { const s = m as T.MeshStandardMaterial; s.map?.dispose(); s.normalMap?.dispose(); m.dispose() } } })
    this.escena.environment?.dispose(); this.sol.shadow.dispose()
    this.caras.forEach((t) => t.dispose()); this.geos.forEach((g) => g.dispose()); this.rotulos.replaceChildren()
    this.r.dispose()
    // Libera la memoria gráfica en el acto. En desarrollo no: el recambio en caliente reutiliza el lienzo.
    if (!import.meta.env.DEV) this.r.forceContextLoss()
  }
}
