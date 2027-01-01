import * as T from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import type { Animacion } from '../motor/animaciones'
import { dentro, radioPeana, type Punto } from '../motor/geometria'
import { agenteDe, controlDe, type Partida, type Unidad } from '../motor/partida'
import type { Mascara, Primitiva } from '../motor/proyecciones'
import { libreaDe, temaDe } from '../ui/emblemas'
import { Capas3D, V3 } from './capas3d'
import { Efectos3D, ESTILO } from './efectos3d'
import { ambienteDe, BRASEROS, crearHDRI, crearLlamas, crearMesa, crearNave, crearTelon, RUMBO_SOL, type Nave } from './entorno3d'
import { crearMateriales, texturaRuido, type Materiales } from './materiales3d'
import { Focales } from './focales3d'
import { Animador } from './animador3d'
import { escalaDe, Forja, nivelDe, pintarMini, type MatMini, type Molde } from './miniaturas'
import { ALTO_REAL, Pov, type Marca } from './pov3d'
import { PERFILES, type CapasVisuales, type Nivel3D, type Perfil } from './perfiles'
import { Revelado } from './revelado'
import { crearVida, type Vida } from './vida3d'
import { ANCHO_STANDEE, lamina, peana, peanaEscena, recortar, type Recorte } from './standee3d'
import { cascote, en, Taller } from './taller3d'
import { ALTURA, construirPieza, construirRestos } from './terreno3d'

export interface Toque { punto: Punto; unidad: string | null; pieza: string | null; objetivo: string | null }
export interface Oyentes {
  onToque(t: Toque): void
  onCursor(p: Punto | null, unidad: string | null): void
  /** Devuelve qué se puede arrastrar desde ese toque, o null para que se mueva la cámara */
  agarrable(t: Toque): { tipo: 'u' | 'z' | 'o'; id: string } | null
  onArrastre(a: { tipo: 'u' | 'z' | 'o'; id: string }, p: Punto): void
  onPerdido(): void
  /** Clic derecho sin arrastrar o pulsación larga con el dedo */
  onMenu(unidad: string | null, x: number, y: number): void
}
interface Ficha3D {
  id: string; clave: string; familia: string; g: T.Group; cuerpo: T.Group; /** Bisagra del standee: se inclina hacia la cámara y se balancea */ pie: T.Group; cara: T.MeshStandardMaterial; impreso: T.MeshStandardMaterial; aro: T.MeshStandardMaterial; disco: T.Mesh; tapa: T.Mesh; mordaza: T.Mesh; gema: T.Mesh; capucha: T.Mesh; gemaMat: T.MeshStandardMaterial; vida: T.Mesh; vidaMat: T.MeshBasicMaterial; halo: T.ShaderMaterial; veneno: T.Mesh; toques: T.Object3D[]
  r: number; alto: number; heridas: number; destino: T.Vector3; ruta: { pts: T.Vector3[]; t: number; dura: number } | null; golpe: number; destello: number; caida: number; alza: number; alzaMeta: number; giro: number; activa: boolean
  /** Miniatura esculpida: no gira con la cámara, mira a donde actúa */ fijo: T.Group; molde: Molde | null; mini: T.Mesh<T.BufferGeometry, MatMini> | null; nivel: number; anim: Animador | null; escena: T.Group | null; rumbo: number; rumboMeta: number; usada: boolean
  /** Muelle del balanceo: ángulo y velocidad en dos ejes */ osc: { x: number; z: number; vx: number; vz: number }; antes: T.Vector3
}
/** Cada retrato se monta una vez por equipo, agente y librea. */
export const claveCara = (p: Partida, u: { lado: 0 | 1; agente: string }) => `${p.equipos[u.lado].id}/${u.agente}/${libreaDe(p.equipos, u.lado)}`
const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const GROSOR = 0.3, FOV_MESA = 32, VACIA = new T.BufferGeometry()
/** Luz propia del retrato impreso, para que se lea también en sombra */
const BRILLO = 0.42

/** A tamaño real, los más bajos tendrían la barandilla a la altura de los ojos: la cámara se pone de puntillas. */
const OJO_MINIMO = 1.22

export class Escena3D {
  private r: T.WebGLRenderer
  readonly escena = new T.Scene()
  private camara = new T.PerspectiveCamera(FOV_MESA, 1, 1, 160)
  private mando: MapControls
  private revelado: Revelado | null = null
  private perfil: Perfil
  private ruido = texturaRuido()
  private vida: Vida; private nave: Nave; private llamas: T.InstancedMesh
  private tiempoGpu = { value: 0 }
  private capas = new Capas3D()
  private fx: Efectos3D; private humo: Efectos3D
  private mats: Materiales
  private cargador = new T.TextureLoader()
  private fichas = new Map<string, Ficha3D>()
  private terreno = new T.Group(); private objetivos = new T.Group(); private marcadores = new T.Group()
  private firmaTerreno = ''; private firmaObjetivos = ''; private firmaMarcadores = ''
  private suelo: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>; private sueloId = ''
  private huella: { lienzo: HTMLCanvasElement; mapa: T.CanvasTexture }
  private cielo = new T.HemisphereLight(0xffffff, 0x222222, 1); private contra = new T.DirectionalLight(0xffffff, 0)
  private entorno: T.WebGLRenderTarget | null = null
  private sol: T.DirectionalLight; private destelloLuz = new T.PointLight(0xffb060, 0, 14, 1.6); private braseros: T.PointLight[] = []
  private reloj = new T.Clock(); private id = 0; private sucio = true; private ultimo = 0; private tiempo = 0
  private rayo = new T.Raycaster(); private plano = new T.Plane(new T.Vector3(0, 1, 0), 0)
  private p: Partida | null = null
  private escala = { value: 600 }
  private pendientes: { cuando: number; haz: () => void }[] = []
  private trazos: { m: T.Mesh; de: T.Vector3; a: T.Vector3; t: number; dura: number; arco: number; /** Color de la estela, o 0 si no deja */ estela: number; fin: () => void }[] = []
  private anillos: { m: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>; t: number; dura: number; r: number }[] = []
  private quemas: { m: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; t: number; dura: number; piedras?: T.Group }[] = []
  private destellos: { m: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>; t: number; dura: number }[] = []
  private vuelo: { desde: T.Vector3; hasta: T.Vector3; camDe: T.Vector3; camA: T.Vector3; t: number; dura: number } | null = null
  /** Plano corto de una baja: guarda desde dónde hay que volver */
  private corto: { hasta: number; objetivo: T.Vector3; camara: T.Vector3; encuadre: 'inclinada' | 'cenital' | null } | null = null
  private cuadro = performance.now()
  /** Nadie la está viendo: pestaña oculta, ventana tapada o panel cerrado */
  private get dormida() { return document.hidden || performance.now() - this.cuadro > 900 }
  private etiquetas: { el: HTMLElement; p: T.Vector3; /** Tamaño en pulgadas del tablero, para los números que acompañan a cada ficha */ mide?: number }[] = []
  private caras = new Map<string, T.Texture>(); private recortes = new Map<string, Recorte>(); private cantos = new Map<string, T.MeshPhysicalMaterial>()
  private placas = new Map<string, HTMLElement>()
  private azimut = 9; private polar = 9
  private geos = new Map<string, T.BufferGeometry>()
  private vertical = false; private ancho = 0
  /** Vista de conjunto en uso; null cuando la persona ha movido la cámara a su gusto */
  private encuadre: 'inclinada' | 'cenital' | null = 'inclinada'
  private alta: boolean
  private sinOclusion = false; private sinAire = false
  /** Parte de la resolución que se conserva, y fotogramas medidos en movimiento */
  private rebaja = 1; private medidos = 0; private suma = 0
  private temblor = 0; private dominio = new Map<string, 0 | 1 | null>(); private tiempoAnim = 0; private quieta = matchMedia('(prefers-reduced-motion: reduce)').matches
  private forja: Forja; private focales: Focales; private restos = new T.Group(); private firmaRestos = ''; private pov: Pov | null = null; private marcas: Marca[] = []; private crece = 0; private telon: T.Mesh<T.CylinderGeometry, T.ShaderMaterial> | null = null
  private ro: ResizeObserver

  constructor(private lienzo: HTMLCanvasElement, private rotulos: HTMLElement, private oye: Oyentes, private nivel: Nivel3D, /** Baja la resolución sola si los fotogramas tardan */ private adapta: boolean, /** Bando que se ve en el lado cercano cuando el tablero va en vertical */ private frente: 0 | 1 = 0, private visual: CapasVisuales = { standees: true, atmosfera: true, post: true, cine: false }) {
    const f = (this.perfil = PERFILES[nivel])
    this.alta = f.post
    this.r = new T.WebGLRenderer({ canvas: lienzo, antialias: nivel !== 'baja' && !f.post, powerPreference: nivel === 'baja' ? 'default' : 'high-performance' })
    this.r.toneMapping = T.ACESFilmicToneMapping
    this.r.transmissionResolutionScale = 0.5
    this.r.shadowMap.enabled = f.sombra > 0
    // PCFSoft deja objetos sin dibujar en esta versión de three (desajuste de muestreador): PCF normal no.
    this.r.shadowMap.type = T.PCFShadowMap
    this.r.shadowMap.autoUpdate = false
    this.escena.background = new T.Color(0x0b0c0e)
    this.escena.fog = new T.Fog(0x0b0c0e, 52, 128)
    this.ruido.anisotropy = Math.min(4, f.aniso)
    this.mats = crearMateriales(this.cargador, { ...f, aniso: Math.min(f.aniso, this.r.capabilities.getMaxAnisotropy()) }, this.ruido)
    this.sol = new T.DirectionalLight(0xffdfae, 2.4)
    this.sol.position.copy(RUMBO_SOL).multiplyScalar(1.3)
    this.sol.castShadow = f.sombra > 0
    this.sol.shadow.mapSize.setScalar(f.sombra || 512)
    Object.assign(this.sol.shadow.camera, { left: -20, right: 20, top: 18, bottom: -18, near: 2, far: 70 })
    this.sol.shadow.bias = -0.0004; this.sol.shadow.normalBias = 0.022; this.sol.shadow.radius = f.sombra > 2048 ? 5 : 3
    this.escena.add(this.cielo, this.sol, this.contra, this.contra.target, this.destelloLuz)
    const c = document.createElement('canvas'); c.width = 960; c.height = 704
    this.huella = { lienzo: c, mapa: new T.CanvasTexture(c) }
    this.suelo = new T.Mesh(new T.PlaneGeometry(30, 22).rotateX(-Math.PI / 2), this.pavimento())
    // Hasta que se sabe qué escenario toca no hay textura que dibujar.
    this.suelo.receiveShadow = true; this.suelo.visible = false
    this.escena.add(this.suelo, this.terreno, this.objetivos, this.marcadores, this.capas.grupo, crearMesa(f, this.mats))
    this.nave = crearNave(f, this.mats, this.ruido, this.tiempoGpu)
    this.nave.atmosfera.visible = visual.atmosfera
    if (!f.nave) this.escena.add((this.telon = crearTelon(this.ruido)))
    this.llamas = crearLlamas(BRASEROS.map(([a, b]) => new T.Vector3(a * 16.05, 0.92, b * 12.05)), 1.9, this.ruido, this.tiempoGpu)
    this.vida = crearVida(f, this.mats, this.ruido, this.tiempoGpu)
    this.vida.grupo.visible = visual.atmosfera
    this.escena.add(this.nave.grupo, this.vida.grupo, this.llamas)
    if (f.luces) for (const [a, b] of BRASEROS) { const l = new T.PointLight(0xff8a3c, 14, 13, 1.7); l.position.set(a * 15.4, 2.3, b * 11.4); this.escena.add(l); this.braseros.push(l) }
    this.forja = new Forja(this.r, nivel)
    this.focales = new Focales(f, this.forja, this.ruido, this.tiempoGpu, () => this.sombras())
    this.escena.add(this.focales.grupo, this.restos)
    this.fx = new Efectos3D(this.escala); this.humo = new Efectos3D(this.escala, { ruido: this.ruido })
    this.fx.puntos.renderOrder = 12; this.humo.puntos.renderOrder = 11
    this.escena.add(this.humo.puntos, this.fx.puntos)
    this.mando = new MapControls(this.camara, lienzo)
    Object.assign(this.mando, { enableDamping: true, dampingFactor: 0.12, minDistance: 9, maxDistance: 74, maxPolarAngle: 1.24, screenSpacePanning: false, zoomToCursor: true })
    this.mando.addEventListener('change', () => { const t = this.mando.target; t.x = T.MathUtils.clamp(t.x, -15, 15); t.z = T.MathUtils.clamp(t.z, -11, 11); t.y = 0; this.sucio = true })
    this.mando.addEventListener('start', () => { this.vuelo = null; this.encuadre = null; this.corto = null })
    this.ro = new ResizeObserver(() => this.medir())
    this.ro.observe(lienzo.parentElement!)
    this.medir()
    this.vista('inclinada', true)
    this.escuchar()
    lienzo.addEventListener('webglcontextlost', this.perdido)
    const gira = () => { this.id = requestAnimationFrame(gira); this.paso() }
    gira()
  }

  /** Suelo con relieve, humedad y la sombra de contacto de cada pieza. */
  private pavimento() {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: this.perfil.envejece ? 1 : 0.9, metalness: this.perfil.envejece ? 1 : 0 }), u = { uHuella: { value: this.huella.mapa }, uRuido: { value: this.ruido } }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uHuella; uniform sampler2D uRuido; float eHue, eGra;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n { vec2 q=vMapUv*vec2(30.,22.); eHue=texture2D(uHuella,vMapUv).r; vec4 a=texture2D(uRuido,q*.61), b=texture2D(uRuido,q*.047); eGra=a.g; diffuseColor.rgb*=(.72+a.g*.36+a.a*.2)*(.78+b.r*.44)*mix(.2,1.,eHue); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+(eGra-.5)*.16,.15,1.);')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=eHue; reflectedLight.indirectSpecular*=eHue*eHue;')
    }
    return m
  }
  /** Hornea la oclusión de la escenografía sobre el suelo: una mancha difusa bajo cada pieza. */
  private hornear(ps: Partida['terreno']) {
    const c = this.huella.lienzo, x = c.getContext('2d')!, k = c.width / 30
    x.setTransform(1, 0, 0, 1, 0, 0); x.shadowColor = 'transparent'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
    // La silueta se dibuja fuera del lienzo y solo entra su sombra: así hay desenfoque en todos los navegadores.
    const mancha = (px: number, py: number, an: number, al: number, g: number, blur: number, a: number) => { x.save(); x.shadowColor = `rgba(0,0,0,${a})`; x.shadowBlur = blur * k; x.shadowOffsetX = c.width * 2; x.translate(px * k - c.width * 2, py * k); x.rotate((g * Math.PI) / 180); x.fillStyle = '#000'; x.fillRect((-an / 2) * k, (-al / 2) * k, an * k, al * k); x.restore() }
    for (const z of ps) { const bajo = z.tipo === 'alambre', hueco = z.tipo === 'plataforma'; mancha(z.x, z.y, z.an + 0.3, z.al + 0.3, z.g, 1.5, bajo ? 0.2 : 0.5); mancha(z.x, z.y, z.an, z.al, z.g, 0.35, bajo ? 0.12 : hueco ? 0.6 : 0.85) }
    for (const [a, b, w, h] of [[15, -0.3, 32, 0.6], [15, 22.3, 32, 0.6], [-0.3, 11, 0.6, 24], [30.3, 11, 0.6, 24]]) mancha(a, b, w, h, 0, 0.9, 0.7)
    this.huella.mapa.needsUpdate = true
  }
  /** Cambia luz, cielo, bruma y reflejos según el escenario. */
  private vestir(suelo: string) {
    const a = ambienteDe(suelo), f = this.perfil, m = this.suelo.material, hd = f.hd ? '-hd' : ''
    this.entorno?.dispose()
    this.entorno = crearHDRI(this.r, a)
    this.escena.environment = this.entorno.texture; this.escena.environmentIntensity = f.envejece ? 0.62 : 0.8
    this.cielo.color.set(a.cielo); this.cielo.groundColor.set(a.tierra); this.cielo.intensity = a.relleno
    this.sol.color.set(a.sol); this.sol.intensity = a.fuerza
    ;(this.escena.background as T.Color).set(a.bruma); (this.escena.fog as T.Fog).color.set(a.bruma)
    this.r.toneMappingExposure = a.exposicion
    this.telon?.material.uniforms.bruma.value.set(a.bruma).multiplyScalar(1.6); this.telon?.material.uniforms.luz.value.set(a.ventana); this.nave.vestir(a); this.vida.vestir(suelo === 'lodo' ? 0x3d4a2c : suelo === 'placa' ? 0x7a2415 : 0x5c1c22, a.haz); this.suelo.visible = true
    const cargar = (n: string, color: boolean) => { const t = this.cargador.load(`./arte/${n}-${suelo}${hd}.webp`, () => { this.sucio = true }); if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(f.aniso, this.r.capabilities.getMaxAnisotropy()); return t }
    m.map?.dispose(); m.normalMap?.dispose(); m.roughnessMap?.dispose()
    m.map = cargar('t', true); m.normalMap = cargar('n', false); m.normalScale.setScalar(0.85)
    if (f.envejece) { const o = cargar('o', false); m.roughnessMap = m.metalnessMap = m.aoMap = o }
    m.needsUpdate = true
  }
  /** Enciende o apaga capas del acabado sin reconstruir la escena. */
  capasVisuales(v: CapasVisuales) {
    const post = v.post !== this.visual.post
    this.visual = v
    this.nave.atmosfera.visible = this.vida.grupo.visible = v.atmosfera
    if (this.revelado) this.revelado.aire = v.atmosfera ? 1 : 0
    this.azimut = 9
    if (!v.cine && !v.accion) this.corto = null
    if (post) this.medir()
    this.sombras()
  }
  private medir() {
    const c = this.lienzo.parentElement!, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight), k = Math.min(this.perfil.densidad, devicePixelRatio) * this.rebaja, v = w === this.ancho ? this.vertical : w / h < 0.9
    // Plegar un panel cambia el alto, no el ancho: el tablero no se da la vuelta por eso.
    this.ancho = w
    this.r.setPixelRatio(k)
    this.r.setSize(w, h, false)
    this.camara.aspect = w / h
    this.camara.updateProjectionMatrix()
    this.escala.value = (h * k) / (2 * Math.tan((this.camara.fov * Math.PI) / 360))
    this.revelado?.dispose()
    this.revelado = this.perfil.post && this.visual.post ? new Revelado(this.r, Math.round(w * k), Math.round(h * k), this.perfil.oclusion && !this.sinOclusion, this.perfil.volumen && !this.sinAire ? { pasos: this.perfil.volumen, sol: this.sol, ruido: this.ruido, fuegos: BRASEROS.map(([a, b]) => new T.Vector3(a * 16.05, 1.7, b * 12.05)) } : null, this.perfil.lente) : null
    if (this.revelado) this.revelado.aire = this.visual.atmosfera ? 1 : 0
    if (v !== this.vertical) { this.vertical = v; this.encuadre = 'inclinada' }
    // El hueco del tablero cambia con el panel de acciones: la vista de conjunto se vuelve a ajustar.
    if (this.mando && this.encuadre && !this.pov) this.vista(this.encuadre, true)
    // Cambiar el tamaño borra el lienzo: se repinta en el mismo instante para que no parpadee.
    if (this.mando) this.pintar()
  }
  /** Coloca la cámara para que quepa el tablero entero. */
  vista(modo: 'inclinada' | 'cenital' | 'girar', ya = false) {
    this.encuadre = modo === 'girar' ? null : modo
    const az = modo === 'girar' ? this.mando.getAzimuthalAngle() + Math.PI / 2 : this.vertical ? (this.frente ? Math.PI / 2 : -Math.PI / 2) : 0, polar = modo === 'cenital' ? 0.02 : modo === 'girar' ? this.mando.getPolarAngle() : 0.74
    const tumbada = Math.abs(Math.sin(az)) > 0.7, an = (tumbada ? 24 : 32) / 2, al = ((tumbada ? 32 : 24) * Math.cos(polar)) / 2, f = Math.tan((FOV_MESA * Math.PI) / 360)
    const d = Math.max(al / f, an / (f * this.camara.aspect)) * 1.0 + (modo === 'cenital' ? 0 : 4.6)
    this.volar(new T.Vector3(0, 0, 0), new T.Vector3(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)).multiplyScalar(d), ya)
  }
  private volar(hasta: T.Vector3, camA: T.Vector3, ya = false, dura = 0.6) {
    // Desde los ojos de un agente, la cámara de la mesa no se mueve: se recoloca al volver.
    if (this.pov) return
    if (ya || this.dormida) { this.mando.target.copy(hasta); this.camara.position.copy(camA); this.mando.update(); this.vuelo = null; this.sucio = true; return }
    this.vuelo = { desde: this.mando.target.clone(), hasta, camDe: this.camara.position.clone(), camA, t: 0, dura }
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
  /** Se acerca a una baja y luego devuelve la cámara a donde estaba, salvo que alguien la toque. */
  private planoCorto(f: Ficha3D) {
    if (!this.visual.cine || this.dormida || this.corto || this.pov) return
    const o = this.vuelo?.hasta ?? this.mando.target, c = this.vuelo?.camA ?? this.camara.position
    this.corto = { hasta: this.tiempo + 1.9, objetivo: o.clone(), camara: c.clone(), encuadre: this.encuadre }
    const t = f.g.position.clone().setY(0), v = c.clone().sub(o)
    this.volar(t, t.clone().add(v.setLength(Math.min(v.length(), 19))), false, 0.75)
  }

  /** Encuadra a quien ataca y a su blanco mientras dura el ataque, y vuelve. */
  private planoAccion(a: Ficha3D, b: Ficha3D, dura: number) {
    if (!this.visual.accion || this.dormida || this.corto || this.pov) return
    const o = this.vuelo?.hasta ?? this.mando.target, c = this.vuelo?.camA ?? this.camara.position, medio = a.g.position.clone().lerp(b.g.position, 0.55).setY(0), v = c.clone().sub(o)
    this.corto = { hasta: this.tiempo + dura, objetivo: o.clone(), camara: c.clone(), encuadre: this.encuadre }
    this.volar(medio, medio.clone().add(v.setLength(T.MathUtils.clamp(a.g.position.distanceTo(b.g.position) * 1.7 + 11, 15, Math.max(15, v.length())))), false, 0.55)
  }

  /* ───────── punto de vista ───────── */
  /** Entra en los ojos de un agente, pasa a los de otro o, con null, vuelve a la mesa. No toca la partida. */
  puntoDeVista(id: string | null, hacia: string | null = null) {
    const f = id ? this.fichas.get(id) : null, quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!f || !f.g.visible) {
      if (!this.pov || this.pov.sale) return
      this.pov.salir(this.antes!.camara, this.antes!.giro, FOV_MESA); if (quieto || this.dormida) this.moverPov(0, true)
      this.sucio = true; return
    }
    if (this.pov && !this.pov.sale) { if (this.pov.id === id) return; this.pov.pasar(id!, this.camara) }
    else {
      if (!this.pov) { const v = this.vuelo ?? this.corto; if (v) { const o = this.corto?.objetivo ?? this.vuelo!.hasta, k = this.corto?.camara ?? this.vuelo!.camA; this.mando.target.copy(o); this.camara.position.copy(k); this.mando.update(); this.vuelo = null; this.corto = null } this.antes = { camara: this.camara.position.clone(), giro: this.camara.quaternion.clone() } }
      this.pov?.soltar(); this.pov = new Pov(id!, this.camara, this.rotulos); this.mando.enabled = false
    }
    const pov = this.pov!
    pov.ponerOjo(this.ojoDe(f))
    // Mira a su blanco; si no hay, al enemigo mejor colocado; si tampoco, al frente.
    const b = this.fichas.get(hacia ?? this.marcas.find((m) => m.elegido)?.id ?? this.marcas.find((m) => m.estado !== 'tapado')?.id ?? this.marcas[0]?.id ?? '')
    pov.mirarA(b ? this.ojoDe(b).setY(b.destino.y + GROSOR + b.alto * 0.5) : this.ojoDe(f).add(new T.Vector3(Math.sin(f.rumbo), 0, Math.cos(f.rumbo))), true)
    if (quieto || this.dormida) this.moverPov(0, true)
    this.sombras()
  }
  private antes: { camara: T.Vector3; giro: T.Quaternion } | null = null
  /** Gira la vista hacia un enemigo sin dejar los ojos del agente. */
  mirarA(id: string) { const f = this.fichas.get(id); if (f && this.pov) { this.pov.mirarA(f.destino.clone().setY(f.destino.y + GROSOR + f.alto * 0.5), matchMedia('(prefers-reduced-motion: reduce)').matches); this.sucio = true } }
  girarVista(dx: number, dy: number) { this.pov?.girar(dx, dy); this.sucio = true }
  optica(k: number) { this.pov?.optica(k); this.sucio = true }
  /** Estado de cada enemigo, calculado por el motor de reglas. */
  marcar(ms: Marca[]) { this.marcas = ms; this.sucio = true }
  private moverPov(dt: number, ya = false) {
    const pov = this.pov!, f = this.fichas.get(pov.id)
    if (f && !pov.sale) pov.ponerOjo(this.ojoDe(f).sub(f.destino).add(f.g.position))
    const vivo = pov.avanzar(dt, this.camara, ya || this.dormida, 0)
    this.escala.value = (this.r.domElement.height) / (2 * Math.tan((this.camara.fov * Math.PI) / 360))
    this.crecer(T.MathUtils.smoothstep(pov.k, 0.1, 0.8))
    if (this.telon) this.telon.visible = pov.k > 0.3
    // Zonas y trayectorias se leen desde arriba; a ras de suelo solo estorban.
    this.capas.grupo.visible = pov.k < 0.5
    if (pov.sale && pov.k <= 0) {
      pov.soltar(); this.pov = null; this.mando.enabled = true; this.camara.fov = FOV_MESA; this.camara.near = 1; this.camara.updateProjectionMatrix()
      this.camara.position.copy(this.antes!.camara); this.camara.quaternion.copy(this.antes!.giro); this.antes = null
      if (this.telon) this.telon.visible = false; this.capas.grupo.visible = true; this.crecer(0); this.medir(); this.mando.update(); this.azimut = 9; this.sombras()
      return true
    }
    return vivo
  }
  /** En los ojos de un agente, muros y pilares suben a su altura de juego: nadie ve por encima de lo que la regla tapa. */
  private crecer(k: number) {
    if (Math.abs(k - this.crece) < 0.001 && k !== 0) return
    this.crece = k
    for (const g of this.terreno.children) { const t = g.userData.tipo as string | undefined, a = t && ALTO_REAL[t]; if (a) g.scale.y = 1 + (a / ALTURA[t] - 1) * k }
    this.r.shadowMap.needsUpdate = true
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
    if (this.p) for (const u of this.p.unidades) if (claveCara(this.p, u) === clave) { const f = this.fichas.get(u.id); if (f) { f.cara.map = t; f.cara.needsUpdate = true } }
    this.sucio = true
  }
  /** Troquela el retrato de cada agente y lo monta en su acrílico. */
  ponerStandee(clave: string, img: HTMLImageElement, foto: boolean, color: string) {
    let k: Recorte
    try { k = recortar(img, foto, color, this.perfil.envejece) } catch { return }
    const v = this.recortes.get(clave)
    this.recortes.set(clave, k)
    for (const f of this.fichas.values()) if (f.clave === clave) this.montar(f)
    if (v) { v.mapa.dispose(); v.relieve?.dispose(); v.placa.dispose() }
    this.sombras()
  }
  private montar(f: Ficha3D) {
    const k = this.recortes.get(f.clave)
    f.pie.children.filter((x) => x.userData.placa).forEach((x) => f.pie.remove(x))
    if (!k) return
    f.impreso.map = f.impreso.emissiveMap = k.mapa; if (k.relieve) f.impreso.normalMap = k.relieve
    f.impreso.needsUpdate = true
    const l = new T.Mesh(this.geo('lamina', lamina), f.impreso); l.castShadow = true; l.receiveShadow = true; l.userData.placa = true
    f.pie.add(l)
    if (this.perfil.detalle) { const p = new T.Mesh(k.placa, [this.mats.cristal, this.canto(f.familia)]); p.castShadow = false; p.userData.placa = true; f.pie.add(p) }
    f.pie.userData.lista = true
    this.azimut = 9
  }
  /** Canto del acrílico: recoge la luz del bando, como el metacrilato teñido. */
  private canto(familia: string) {
    let m = this.cantos.get(familia)
    if (!m) { const t = temaDe(familia); m = new T.MeshPhysicalMaterial({ color: t.vivo, emissive: t.acento, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0, clearcoat: this.alta ? 1 : 0, transparent: true, opacity: 0.88 }); this.cantos.set(familia, m) }
    return m
  }
  private geo(k: string, f: () => T.BufferGeometry) { let g = this.geos.get(k); if (!g) this.geos.set(k, (g = f())); return g }
  private altura(x: number, y: number) { const z = this.p?.terreno.find((q) => ['plataforma', 'contenedor'].includes(q.tipo) && dentro({ x, y }, q)); return z ? ALTURA[z.tipo] : 0 }
  private nueva(p: Partida, u: Unidad): Ficha3D {
    const a = agenteDe(p, u), r = radioPeana(a.peana), familia = libreaDe(p.equipos, u.lado), t = temaDe(familia), clave = claveCara(p, u), g = new T.Group(), cuerpo = new T.Group(), pie = new T.Group(), k = r.toFixed(3), alto = 0.8 + r * 1.9
    if (!this.geos.has(`canto${k}`)) for (const [n, x] of Object.entries(peana(r, this.perfil.detalle, GROSOR))) this.geos.set(`${n}${k}`, x)
    const malla = (n: string, m: T.Material) => { const x = new T.Mesh(this.geos.get(`${n}${k}`)!, m); x.castShadow = x.receiveShadow = true; return x }
    // Peana de cuatro piezas: canto remachado, aro con el tono del bando, escena en relieve y mordaza.
    const aro = new T.MeshStandardMaterial({ color: t.acento, roughness: 0.3, metalness: 0.7, emissive: t.acento, emissiveIntensity: 0.22 }), cara = new T.MeshStandardMaterial({ color: 0xffffff, map: this.caras.get(clave) ?? null, roughness: 0.5, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 })
    const impreso = this.alta ? new T.MeshPhysicalMaterial({ clearcoat: 0.55, clearcoatRoughness: 0.25 }) : new T.MeshStandardMaterial()
    Object.assign(impreso, { roughness: 0.5, metalness: 0.08, alphaTest: 0.5, alphaToCoverage: this.nivel !== 'baja', emissiveIntensity: BRILLO }); impreso.emissive.set(0xffffff); impreso.normalScale.setScalar(0.85)
    const canto = malla('canto', this.mats.oscuro), anillo = malla('aro', aro), tapa = malla('tapa', this.mats.talla), mordaza = malla('mordaza', this.mats.laton)
    const disco = new T.Mesh(this.geo(`d${k}`, () => new T.CircleGeometry(r * 0.855, 48).rotateX(-Math.PI / 2)), cara)
    disco.position.y = GROSOR * 0.95; disco.receiveShadow = true
    // La orden se distingue por forma y por color: punta naranja si está trabado, escudo azul si se oculta.
    const gemaMat = new T.MeshStandardMaterial({ color: 0x223, roughness: 0.2, metalness: 0.2, emissiveIntensity: 1.7 }), gema = new T.Mesh(this.geo('g', () => new T.OctahedronGeometry(0.17).scale(0.8, 1.25, 0.8)), gemaMat), capucha = new T.Mesh(this.geo('gc', () => new T.CylinderGeometry(0.17, 0.1, 0.13, 6)), gemaMat)
    for (const m of [gema, capucha]) { m.position.set(-r * 0.8, GROSOR + 0.17, r * 0.72); m.castShadow = true }
    const vidaMat = new T.MeshBasicMaterial({ color: 0x9ccc72, transparent: true }), vida = new T.Mesh(new T.BufferGeometry(), vidaMat)
    const sombra = new T.Mesh(this.geo(`s${k}`, () => new T.PlaneGeometry(r * 3.7, r * 3.7).rotateX(-Math.PI / 2)), this.mats.sombra), vacia = new T.Mesh(this.geo(`v${k}`, () => new T.RingGeometry(r * 1.04, r * 1.24, 56).rotateX(-Math.PI / 2)), this.negro)
    sombra.position.y = 0.012; vacia.position.y = 0.05; vida.position.y = 0.06
    const halo = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { color: { value: new T.Color(0xffe9b0) }, op: { value: 0 }, activa: { value: 0 }, t: this.tiempoGpu }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 color; uniform float op; uniform float activa; uniform float t; varying vec2 q; void main(){ float r=length(q), a=atan(q.y,q.x)/6.2832; if(activa>1.5){ float g=t*(activa>2.5?.09:0.); float s=abs(fract((a+g)*4.)-.5); float corch=smoothstep(.72,.75,r)*(1.-smoothstep(.83,.86,r))*step(s,.2); float aguja=smoothstep(.62,.64,r)*(1.-smoothstep(.97,.99,r))*step(abs(s-.0),.018); float pul=activa>2.5?.8+.2*sin(t*6.):.75; gl_FragColor=vec4(color*(corch+aguja*1.4+(1.-smoothstep(0.,.2,abs(r-.79)))*.22)*op*pul*1.5,1.); return; } float an=smoothstep(.76,.79,r)*(1.-smoothstep(.86,.89,r)); float m=smoothstep(.12,.16,abs(fract(a*4.+t*.12)-.5)); float ext=smoothstep(.9,.92,r)*(1.-smoothstep(.97,1.,r))*step(.62,fract(a*24.-t*.3)); float gl=(1.-smoothstep(.0,.22,abs(r-.82)))*.25; float k=(mix(an,an*m+ext,activa)+gl)*op; gl_FragColor=vec4(color*k*1.35,1.); }' })
    const aureola = new T.Mesh(this.geo(`h${k}`, () => new T.PlaneGeometry(r * 3.5, r * 3.5).rotateX(-Math.PI / 2)), halo)
    aureola.position.y = 0.07
    const veneno = new T.Mesh(this.geo('p', () => new T.IcosahedronGeometry(0.15, 0)), new T.MeshStandardMaterial({ color: 0x9fc23a, emissive: 0x6f9a12, emissiveIntensity: 1.1, roughness: 0.3 }))
    veneno.position.set(r * 0.8, GROSOR + 0.16, r * 0.72)
    const invisible = new T.MeshBasicMaterial({ visible: false }), tacto = new T.Mesh(this.geo(`t${k}`, () => new T.CylinderGeometry(Math.max(0.85, r + 0.15), Math.max(0.85, r + 0.15), 0.7, 12)), invisible), tactoPie = new T.Mesh(this.geo('tp', () => new T.PlaneGeometry(ANCHO_STANDEE * 0.8, 0.94).translate(0, 0.5, 0.03)), invisible)
    tacto.userData.unidad = tactoPie.userData.unidad = u.id
    pie.position.y = GROSOR * 0.86; pie.scale.setScalar(alto); pie.add(tactoPie)
    cuerpo.add(canto, anillo, disco, tapa, mordaza, gema, capucha, veneno, pie)
    const fijo = new T.Group(), tactoMini = new T.Mesh(this.geo(`tm${k}`, () => new T.CapsuleGeometry(Math.max(0.5, r * 0.8), 0.9, 3, 10).translate(0, 1.1, 0)), invisible)
    tactoMini.userData.unidad = u.id; fijo.add(tactoMini)
    g.add(sombra, cuerpo, fijo, vacia, vida, aureola, tacto)
    this.escena.add(g)
    const f: Ficha3D = { id: u.id, clave, familia, g, cuerpo, pie, cara, impreso, aro, disco, tapa, mordaza, gema, capucha, gemaMat, vida, vidaMat, halo, veneno, toques: [tacto, tactoPie, tactoMini], fijo, molde: null, mini: null, anim: null, nivel: -1, escena: null, rumbo: u.lado ? -Math.PI / 2 : Math.PI / 2, rumboMeta: u.lado ? -Math.PI / 2 : Math.PI / 2, usada: false, r, alto, heridas: -1, destino: new T.Vector3(), ruta: null, golpe: 0, destello: 0, caida: u.caida ? 1 : 0, alza: 0, alzaMeta: 0, giro: 0, activa: false, osc: { x: 0, z: 0, vx: 0, vz: 0 }, antes: new T.Vector3() }
    this.fichas.set(u.id, f)
    this.montar(f)
    void this.forja.molde({ equipo: p.equipos[u.lado].id, agente: a.id, familia: p.equipos[u.lado].familia, cabeza: a.cabeza, oficio: a.atributo, peana: a.peana }).then((m) => { if (m && !this.cerrada && this.fichas.get(u.id) === f) this.esculpir(f, m, p.suelo) })
    return f
  }
  /** Pone la escultura del agente sobre una peana con escena propia. */
  private esculpir(f: Ficha3D, m: Molde, suelo: string) {
    const polvo = { losa: 0x4a443b, placa: 0x3d2c24, lodo: 0x3c3320 }[suelo] ?? 0x4a443b, semilla = [...f.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), fase = (semilla % 628) / 100
    const mat = pintarMini(m, f.familia, this.ruido, this.tiempoGpu, { rico: this.perfil.envejece, brillo: this.alta, fase, polvo })
    f.molde = m; f.anim = m.huesos.length ? new Animador(m, mat, fase) : null
    f.mini = (f.anim?.malla as unknown as T.Mesh<T.BufferGeometry, MatMini>) ?? new T.Mesh(m.niveles[2] ?? m.niveles[0] ?? VACIA, mat); f.nivel = 2
    f.mini.scale.setScalar(escalaDe(f.molde!.ficha)); f.mini.castShadow = true; f.mini.receiveShadow = true; f.mini.position.y = GROSOR * 0.84; f.fijo.add(f.mini)
    f.escena = peanaEscena(f.r, this.perfil.detalle, GROSOR, suelo, f.familia, semilla % 4, this.mats, this.geos); f.fijo.add(f.escena)
    f.alto = m.ficha.alto; this.azimut = 9; this.sombras()
  }
  /** Si la figura que se ve es la escultura y no el recorte. */
  private esculpida(f: Ficha3D) { return !!f.mini && this.visual.minis !== false }
  /** Altura de la boca del arma y del pecho, para trazar los disparos. */
  private boca(f: Ficha3D) { return this.esculpida(f) ? GROSOR + f.molde!.ficha.ojo * 0.84 : GROSOR + f.alto * 0.5 }
  private ojoDe(f: Ficha3D, v = new T.Vector3()) { return v.copy(f.destino).setY(f.destino.y + GROSOR * 0.84 + Math.max(OJO_MINIMO, f.molde ? f.molde.ficha.ojo : f.alto * 0.86)) }
  private encarar(f: Ficha3D, p: T.Vector3) { const x = p.x - f.g.position.x, z = p.z - f.g.position.z; if (x * x + z * z > 0.02) f.rumboMeta = Math.atan2(x, z) }
  private negro = new T.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.78 })
  private soltarFicha(f: Ficha3D) { this.escena.remove(f.g); f.vida.geometry.dispose(); f.anim?.soltar(); f.mini?.material.dispose(); for (const m of [f.cara, f.impreso, f.aro, f.gemaMat, f.vidaMat, f.halo, f.veneno.material as T.Material]) m.dispose() }
  /** Orienta los standees: miran a la cámara, se reclinan con ella y desde arriba ceden el sitio al medallón. */
  private orientar() {
    const az = this.pov ? this.pov.rumbo + Math.PI : this.mando.getAzimuthalAngle(), po = this.pov ? 1.4 : this.mando.getPolarAngle()
    if (Math.abs(az - this.azimut) < 0.002 && Math.abs(po - this.polar) < 0.002) return
    this.azimut = az; this.polar = po
    this.r.shadowMap.needsUpdate = true
  }
  private posar(f: Ficha3D) {
    const mini = this.esculpida(f), dentro = this.pov?.id === f.id && this.pov.k > 0.55, v = !mini && this.visual.standees && f.pie.userData.lista ? T.MathUtils.smoothstep(this.polar, 0.2, 0.42) : 0, reclina = (Math.PI / 2 - this.polar) * 0.52, cae = f.caida ? suave(Math.min(1, f.caida / 0.5)) : 0
    // Desde arriba del todo, el medallón con el retrato se lee mejor que una coronilla.
    const deArriba = mini && !this.pov && this.polar < 0.16
    f.fijo.visible = mini && !dentro; f.cuerpo.visible = !dentro
    if (f.mini) f.mini.visible = !deArriba
    if (f.escena) f.escena.visible = !deArriba
    f.pie.visible = v > 0.02; f.pie.scale.setScalar(f.alto * Math.max(0.02, v))
    f.disco.visible = mini ? deArriba : v < 0.5; f.tapa.visible = !f.disco.visible && !mini; f.mordaza.visible = !f.disco.visible && !mini
    if (mini) this.posarMini(f, cae)
    f.cuerpo.rotation.y = this.azimut + (f.giro ? suave(1 - f.giro) * Math.PI * 2 : 0)
    f.pie.rotation.set(-reclina + f.osc.x - cae * (Math.PI / 2 - reclina - 0.06), 0, f.osc.z + cae * 0.22)
  }
  private posarMini(f: Ficha3D, cae: number) {
    const m = f.mini!, c = Math.cos(this.azimut), s = Math.sin(this.azimut), lado = -f.osc.z, hondo = f.osc.x, wx = lado * c + hondo * s, wz = hondo * c - lado * s, h = f.rumbo
    f.fijo.rotation.y = h + (f.giro ? suave(1 - f.giro) * Math.PI * 2 : 0); f.fijo.position.copy(f.cuerpo.position); f.fijo.scale.copy(f.cuerpo.scale)
    // El gesto sale del mismo muelle que mueve los recortes, llevado al frente y al costado de la figura.
    const q = m.material.userData.mandos; q.uPose.value.x = (wx * Math.sin(h) + wz * Math.cos(h)) * 0.85; q.uPose.value.y = -(wx * Math.cos(h) - wz * Math.sin(h)) * 0.85
    if (f.anim) q.uPose.value.x = q.uPose.value.y = 0
    q.uGolpe.value = f.destello; q.uApaga.value = f.usada ? 1 : 0
    // Con esqueleto cae su propio clip; las piezas sin huesos se vuelcan enteras.
    if (f.anim) m.rotation.set(f.ruta ? 0 : f.osc.x * 0.12, 0, 0); else { m.rotation.set(-cae * 1.45, 0, cae * 0.2); m.position.y = GROSOR * 0.84 + cae * 0.12 }
    const n = Math.min(nivelDe((this.escala.value / this.r.getPixelRatio()) * (f.alto / Math.max(0.5, this.camara.position.distanceTo(f.g.position))), this.nivel), f.molde!.niveles.length - 1)
    if (n !== f.nivel) { f.nivel = n; m.geometry = f.molde!.niveles[n]; this.r.shadowMap.needsUpdate = true }
  }
  private pintarVida(f: Ficha3D, n: number, max: number) {
    if (f.heridas === n) return
    f.heridas = n
    f.vida.geometry.dispose()
    f.vida.geometry = new T.RingGeometry(f.r * 1.06, f.r * 1.22, 56, 1, Math.PI / 2, Math.max(0.001, (n / max) * Math.PI * 2)).rotateX(-Math.PI / 2)
    f.vidaMat.color.set(n < max / 2 ? 0xff5a3a : n < max ? 0xf2c14e : 0x9edb68)
  }
  sincronizar(p: Partida, o: { elegida: string | null; arrastre: { tipo: string; id: string; pos: Punto } | null; pieza: string | null; mira?: { blanco: string | null; posibles: string[] } }) {
    const antes = this.p
    this.p = p
    if (antes && antes.id !== p.id) { this.fichas.forEach((f) => this.soltarFicha(f)); this.fichas.clear(); this.quemas.forEach((q) => this.borrarQuema(q)); this.quemas = []; this.pendientes = [] }
    if (this.sueloId !== p.suelo) { this.sueloId = p.suelo; this.vestir(p.suelo) }
    const piezas = p.terreno.map((z) => (o.arrastre?.tipo === 'z' && o.arrastre.id === z.id ? { ...z, ...o.arrastre.pos } : z)), ft = JSON.stringify([piezas, o.pieza])
    if (ft !== this.firmaTerreno) {
      this.firmaTerreno = ft
      this.vaciar(this.terreno)
      this.hornear(piezas)
      for (const z of piezas) { const g = construirPieza(z, this.mats, this.perfil.detalle); g.position.copy(V3(z)); g.rotation.y = (-z.g * Math.PI) / 180; g.userData.pieza = z.id; g.userData.tipo = z.tipo; if (this.crece && ALTO_REAL[z.tipo]) g.scale.y = 1 + (ALTO_REAL[z.tipo] / ALTURA[z.tipo] - 1) * this.crece; if (z.id === o.pieza) { const k = new T.Mesh(new T.BoxGeometry(z.an + 0.5, 0.06, z.al + 0.5), new T.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.5 })); k.position.y = 0.05; g.add(k) } this.terreno.add(g) }
    }
    const objs = p.objetivos.map((x) => ({ ...x, ...(o.arrastre?.tipo === 'o' && o.arrastre.id === x.id ? o.arrastre.pos : {}), c: controlDe(p, x) })), fo = JSON.stringify(objs)
    if (fo !== this.firmaObjetivos) {
      // Quien se hace con un objetivo lo celebra: el más cercano de su bando.
      if (antes?.id === p.id && this.dominio.size) for (const x of objs) if (x.c !== null && x.c !== this.dominio.get(x.id)) { const q = V3(x), f = p.unidades.filter((u) => u.lado === x.c && !u.caida && u.pos).map((u) => this.fichas.get(u.id)!).filter(Boolean).sort((a, b) => a.destino.distanceTo(q) - b.destino.distanceTo(q))[0]; if (f && f.destino.distanceTo(q) < 3) this.luego(1.1, () => f.anim?.gesto('celebrar')) }
      this.dominio = new Map(objs.map((x) => [x.id, x.c]))
      this.firmaObjetivos = fo; this.vaciar(this.objetivos); objs.forEach((x, i) => this.objetivos.add(this.objetivo(p, x, i))) }
    const fm = JSON.stringify(p.marcadores)
    if (fm !== this.firmaMarcadores) { this.firmaMarcadores = fm; this.vaciar(this.marcadores); for (const m of p.marcadores) this.marcadores.add(this.marca(p, m)) }
    // Los restos esperan a que se suelte la pieza o el objetivo que se está arrastrando.
    const fr = JSON.stringify([p.terreno, p.objetivos.map((q) => [q.x, q.y]), p.suelo])
    if (fr !== this.firmaRestos && !o.arrastre) { this.firmaRestos = fr; this.vaciar(this.restos); const g = construirRestos(p.terreno, p.objetivos, p.id, p.suelo, this.mats, this.perfil.detalle); if (g.children.length) this.restos.add(...g.children) }
    for (const u of p.unidades) {
      const f = this.fichas.get(u.id) ?? this.nueva(p, u), a = agenteDe(p, u), pos = o.arrastre?.tipo === 'u' && o.arrastre.id === u.id ? o.arrastre.pos : u.pos
      const visible = !!pos && (!u.caida || f.caida < 1)
      if (pos) { f.destino.copy(V3(pos, this.altura(pos.x, pos.y))); if (!f.g.visible || !f.ruta) { if (!f.ruta) f.g.position.copy(f.destino) } }
      f.g.visible = visible
      this.pintarVida(f, u.heridas, a.heridas)
      f.activa = p.activa?.unidad === u.id
      const usada = p.fase === 'tiroteo' && !u.lista && !f.activa
      f.usada = usada
      f.cara.color.set(usada ? 0x6b6b6b : 0xffffff); f.impreso.color.set(usada ? 0x5a5a5e : 0xffffff); f.impreso.emissiveIntensity = usada ? 0.08 : BRILLO; f.impreso.userData.brillo = f.impreso.emissiveIntensity
      f.aro.color.set(temaDe(f.familia).acento).multiplyScalar(usada ? 0.4 : 1)
      f.gemaMat.color.set(u.orden === 'trabar' ? 0xff8a34 : 0x6f8aa0); f.gemaMat.emissive.set(u.orden === 'trabar' ? 0xd9530c : 0x22384c)
      f.veneno.visible = !!u.fichas.veneno
      const blanco = o.mira?.blanco === u.id, posible = !!o.mira?.posibles.includes(u.id)
      f.gema.visible = u.orden === 'trabar'; f.capucha.visible = !f.gema.visible
      f.halo.uniforms.color.value.set(blanco || posible ? 0xff4a2e : f.activa ? 0xffe2a0 : temaDe(f.familia).vivo); f.halo.uniforms.activa.value = blanco ? 3 : posible ? 2 : f.activa ? 1 : 0
      f.halo.uniforms.op.value = blanco ? 1.25 : posible ? 0.7 : f.activa ? 1 : o.elegida === u.id ? 0.85 : p.fase === 'tiroteo' && !p.activa && u.lista && u.lado === p.turno ? 0.32 : 0
      if (blanco) { const yo = p.activa && this.fichas.get(p.activa.unidad); if (yo) { this.encarar(yo, f.destino); this.encarar(f, yo.destino) } }
      f.alzaMeta = f.activa ? 0.24 : o.elegida === u.id ? 0.14 : 0
      f.anim?.fondo(f.ruta ? 'mover' : f.activa && o.mira && (o.mira.blanco || o.mira.posibles.length) ? 'apuntar' : 'reposo')
      if (!u.caida && f.caida) { f.anim?.levantar(); f.caida = 0; f.cuerpo.scale.setScalar(1) }
    }
    this.rotular(p, o.elegida)
    const turno = p.activa ? p.unidades.find((u) => u.id === p.activa!.unidad)?.lado : p.turno
    this.contra.color.set(temaDe(libreaDe(p.equipos, turno ?? 0)).acento); this.contra.intensity = this.perfil.envejece ? 1.5 : 0.6
    if (this.dormida) this.asentar()
    this.sombras()
  }
  /** Placa con nombre y heridas sobre el agente activo y el elegido. */
  private rotular(p: Partida, elegida: string | null) {
    const ver = new Set([p.activa?.unidad, elegida].filter(Boolean) as string[])
    for (const [id, el] of this.placas) if (!ver.has(id)) { el.remove(); this.placas.delete(id) }
    for (const id of ver) {
      const u = p.unidades.find((x) => x.id === id)
      if (!u || u.caida || !u.pos) { this.placas.get(id)?.remove(); this.placas.delete(id); continue }
      let el = this.placas.get(id)
      if (!el) { el = document.createElement('span'); el.className = 'placa-agente'; el.append(document.createElement('strong'), document.createElement('small')); this.rotulos.append(el); this.placas.set(id, el) }
      el.style.setProperty('--t', temaDe(libreaDe(p.equipos, u.lado)).vivo); el.children[0].textContent = u.nombre; el.children[1].textContent = `${u.heridas}/${agenteDe(p, u).heridas}`
    }
  }
  /** Libera geometrías, materiales y texturas propias; los materiales compartidos del terreno se conservan. */
  private vaciar(g: T.Object3D) {
    const comunes = new Set<T.Material>(Object.values(this.mats))
    g.traverse((x) => {
      if (!(x instanceof T.Mesh || x instanceof T.Points)) return
      x.geometry.dispose()
      for (const m of [x.material].flat() as T.Material[]) { if (comunes.has(m)) continue; (m as T.MeshBasicMaterial).map?.dispose(); m.dispose() }
    })
    g.clear()
  }
  private sombras() { this.r.shadowMap.needsUpdate = true; this.sucio = true }
  private objetivo(p: Partida, x: { x: number; y: number; id: string; c: 0 | 1 | null; marca: 0 | 1 | null; portador: string | null }, i: number) {
    const g = new T.Group(), color = new T.Color(x.c === null ? 0xefe3c4 : temaDe(libreaDe(p.equipos, x.c)).acento)
    g.position.copy(V3(x, x.portador ? 0.9 : this.altura(x.x, x.y)))
    g.userData.objetivo = x.id
    if (x.portador) g.scale.setScalar(0.45)
    const t0 = new Taller(), borde = new T.Mesh(new T.TorusGeometry(0.64, 0.045, 6, 6).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.3, metalness: 0.4, roughness: 0.3 }))
    // Relicario: zócalo hexagonal, garras de latón y un cristal que guarda la luz de quien lo controla.
    t0.mas('oscuro', new T.CylinderGeometry(0.74, 0.86, 0.1, 6).toNonIndexed(), en(0, 0.05)).mas('metal', new T.CylinderGeometry(0.66, 0.72, 0.1, 6).toNonIndexed(), en(0, 0.13))
    if (this.perfil.detalle) for (let n = 0; n < 6; n++) { const a = (n * Math.PI) / 3; t0.caja('laton', 0.12, 0.2, 0.12, en(Math.sin(a) * 0.74, 0.13, Math.cos(a) * 0.74, 0, a), 0.025); }
    // Las garras nacen por detrás del número para no taparlo nunca.
    const frente = this.vertical ? (this.frente ? Math.PI / 2 : -Math.PI / 2) : 0
    if (this.perfil.detalle) for (const d of [-0.95, 0.95]) { const a = frente + Math.PI + d, q = (r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r]; t0.tubo('laton', [q(0.72, 0.2), q(0.66, 0.66), q(0.2, 0.98)], 0.032, 6, 10, 0.5) }
    t0.terminar(this.mats, g)
    borde.position.y = 0.19
    const nucleo = new T.Mesh(new T.OctahedronGeometry(0.1).scale(1, 2, 1), new T.MeshBasicMaterial({ color: color.clone().multiplyScalar(this.alta ? 2.6 : 1) })), cristal = new T.Mesh(new T.OctahedronGeometry(0.22).scale(1, 1.7, 1), this.mats.cristal)
    nucleo.position.y = cristal.position.y = 1.12
    const c = document.createElement('canvas'); c.width = c.height = 128
    const k = c.getContext('2d')!; k.fillStyle = `#${(x.marca === null ? new T.Color(0xefe3c4) : new T.Color(temaDe(libreaDe(p.equipos, x.marca)).vivo)).getHexString()}`; k.font = '700 92px "Saira Semi Condensed", sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(String(i + 1), 64, 70)
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
    const n = new T.Mesh(new T.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true }))
    n.position.y = 0.195; n.rotation.y = frente
    // Haz de luz: se ve desde lejos quién domina cada objetivo.
    const haz = new T.Mesh(new T.CylinderGeometry(0.42, 0.6, 3.6, 24, 1, true).translate(0, 1.8, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { color: { value: color } }, vertexShader: 'varying float h; varying vec3 vN; varying vec3 vV; void main(){ h=uv.y; vN=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); vV=-p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float h; varying vec3 vN; varying vec3 vV; uniform vec3 color; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.5); gl_FragColor=vec4(color*pow(max(0.,1.-h),2.2)*f*.42,1.); }' }))
    for (const k of [haz, nucleo, cristal]) k.userData.alto = true
    g.add(borde, n, haz, nucleo, cristal)
    return g
  }
  private marca(p: Partida, m: Partida['marcadores'][number]) {
    const g = new T.Group(), color = temaDe(libreaDe(p.equipos, m.lado)).acento
    g.position.copy(V3(m, this.altura(m.x, m.y)))
    if (m.tipo === 'humo' || m.tipo === 'moscas') {
      // Nube de volumen aparente: jirones de ruido que giran despacio, con el radio de la regla.
      const n = this.perfil.detalle > 1 ? 34 : 16, pos = new Float32Array(n * 3), s = new Float32Array(n)
      for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n) * 0.72; pos.set([Math.cos(a) * q, 0.25 + ((i * 7) % n) / n * 1.55, Math.sin(a) * q], i * 3); s[i] = (i * 0.618) % 1 }
      const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(pos, 3)); gg.setAttribute('s', new T.BufferAttribute(s, 1))
      const nube = new T.Points(gg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ruido: { value: this.ruido }, t: this.tiempoGpu, escala: this.escala, color: { value: new T.Color(m.tipo === 'humo' ? 0x9aa1a8 : 0x5b661e) } }, vertexShader: 'attribute float s; uniform float t; uniform float escala; varying float vS; varying float vH; void main(){ vS=s; vec3 p=position; float a=t*.12*(s-.3); p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; vH=p.y; vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=(1.05+s*.55)*escala/-q.z; gl_Position=projectionMatrix*q; }', fragmentShader: 'uniform sampler2D ruido; uniform vec3 color; uniform float t; varying float vS; varying float vH; void main(){ vec2 q=gl_PointCoord-.5; float n=texture2D(ruido,q*.6+vS*7.+t*.012).r; float d=length(q)*2.+(n-.5)*1.1; float a=(1.-smoothstep(.1,.95,d))*.34; if(a<.01) discard; gl_FragColor=vec4(color*(.35+n*.6+vH*.22),a);\n#include <colorspace_fragment>\n}' }))
      nube.renderOrder = 9; nube.frustumCulled = false
      g.add(nube)
    } else {
      const tt = new Taller(); tt.mas('oscuro', new T.CylinderGeometry(0.4, 0.46, 0.09, 8).toNonIndexed(), en(0, 0.045)); if (this.perfil.detalle) for (let n = 0; n < 4; n++) tt.caja('laton', 0.07, 0.15, 0.16, en(Math.sin(n * 1.571) * 0.4, 0.1, Math.cos(n * 1.571) * 0.4, 0, n * 1.571), 0.015); tt.terminar(this.mats, g)
      const k = new T.Mesh(new T.CylinderGeometry(0.24, 0.33, 0.16, 8), new T.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.35 })), l = new T.Mesh(new T.SphereGeometry(0.12, 10, 8), new T.MeshBasicMaterial({ color: new T.Color(m.tipo.startsWith('mina') ? 0xff4a30 : 0xffe2a0).multiplyScalar(this.alta ? 2.4 : 1) }))
      k.position.y = 0.16; l.position.y = 0.27; k.castShadow = true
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
      if (x.t === 'golpe') { const a = this.fichas.get(x.de), b = this.fichas.get(x.a); if (a && b) { this.encarar(a, b.g.position); this.encarar(b, a.g.position); this.planoAccion(a, b, 1.6); a.anim?.gesto('golpe'); const toca = a.anim ? a.anim.dura('golpe') * 0.46 : 0; espera = Math.max(espera, toca); this.luego(toca, () => { b.anim?.gesto(b.destello ? 'impacto' : 'golpe', 1.15); const m = a.g.position.clone().lerp(b.g.position, 0.5).setY(0.6); m.y = 1; this.chispas(m, 26, 5, 0xffd27a, 0.12, 0.45); this.fx.rafaga(m, 3, 0.4, 0xffffff, 0.7, 0.12, 0); this.fogonazo(m, 0xffc070, 34); const d = b.g.position.clone().sub(a.g.position).normalize(); this.empujar(b, d, 7); this.empujar(a, d, 3) }) } continue }
      const f = this.fichas.get(x.id)
      if (!f) continue
      if (x.t === 'mover') {
        const pts = x.ruta.map((q) => V3(q, this.altura(q.x, q.y))), l = pts.slice(1).reduce((s, q, i) => s + q.distanceTo(pts[i]), 0)
        if (!this.dormida && pts.length > 1 && l > 0.05) { f.ruta = { pts, t: 0, dura: Math.min(1.5, 0.28 + l * 0.11) }; f.g.position.copy(pts[0]); this.encarar(f, pts[1]) }
      } else if (x.t === 'dano') this.luego(espera, () => { f.golpe = f.anim ? 0.35 : 1; f.destello = 1; f.anim?.gesto('impacto'); const q = f.g.position.clone(); q.y += 0.9; this.chispas(q, 22, 3.6, 0xff6a3a, 0.11, 0.55); this.humear(q, 3, 0x2a2624, 0.5, 0.9); this.empujar(f, new T.Vector3((Math.random() - 0.5), 0, -0.6), 3 + x.n); this.flotar(`−${x.n}`, q, 'dano'); if (x.n >= 5) this.temblor = Math.min(0.5, x.n * 0.05) })
      else if (x.t === 'curar') { this.flotar(`+${x.n}`, f.g.position.clone().setY(0.6), 'curar'); this.fx.rafaga(f.g.position.clone().setY(0.4), 14, 1.6, 0x9be07a, 0.12, 0.8, 1.5) }
      else if (x.t === 'caer') this.luego(espera + 0.12, () => { f.g.visible = true; f.caida = 0.001; f.anim?.gesto('caer'); this.planoCorto(f); this.luego(0.42, () => { const q = f.g.position.clone(); q.y += 0.15; this.humear(q, 9, 0x6a6052, 0.8, 1.5); this.chispas(q, 10, 2.4, 0xffb060, 0.09, 0.7); this.temblor = Math.max(this.temblor, 0.12) }) })
      else if (x.t === 'orden') f.giro = 1
      else if (x.t === 'activar') { this.anillo(f.g.position, 0xffe2a0, 1.9, 0.7); this.fx.rafaga(f.g.position.clone().setY(0.3), 10, 1.4, 0xffd98a, 0.1, 0.7, 1) }
    }
    this.sucio = true
  }
  private luego(s: number, haz: () => void) { if (this.dormida || s <= 0) haz(); else this.pendientes.push({ cuando: this.tiempo + s, haz }) }
  private fogonazo(p: T.Vector3, color: number, fuerza: number) { this.destelloLuz.position.copy(p).setY(1.4); this.destelloLuz.color.set(color); this.destelloLuz.intensity = fuerza }
  /** Onda expansiva: frente fino y brillante con estela, siempre con el borde nítido en su radio real. */
  private anillo(p: T.Vector3, color: number, r: number, dura: number) {
    const m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { color: { value: new T.Color(color) }, k: { value: 0 }, ruido: { value: this.ruido } }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 color; uniform float k; uniform sampler2D ruido; varying vec2 q; void main(){ float r=length(q), f=1.-pow(1.-k,3.); float n=texture2D(ruido,vec2(atan(q.y,q.x)*.6,k*.3)).g; float frente=smoothstep(f-.09,f-.012,r)*(1.-smoothstep(f-.012,f,r)); float estela=smoothstep(f-.55,f,r)*(1.-step(f,r))*n*.5; float a=(frente*1.6+estela)*(1.-smoothstep(.55,1.,k)); if(a<.004) discard; gl_FragColor=vec4(color*a*1.5,1.); }' }))
    m.position.copy(p).setY(p.y + 0.09); m.scale.setScalar(r); m.renderOrder = 7; this.escena.add(m); this.anillos.push({ m, t: 0, dura, r })
  }
  private borrarQuema(q: { m: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; piedras?: T.Group }) { this.escena.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); if (q.piedras) { this.escena.remove(q.piedras); q.piedras.children.forEach((c) => (c as T.Mesh).geometry.dispose()) } }
  private chispas(p: T.Vector3, n: number, v: number, color: number, tam: number, dura: number, grav = -9) { this.fx.rafaga(p, Math.max(3, Math.round(n * this.perfil.chispas)), v, color, tam, dura, grav) }
  private humear(p: T.Vector3, n: number, color: number, tam: number, dura: number, sube = 0.5) { if (!this.perfil.detalle) return; for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, q = Math.random() * 0.7; this.humo.soltar(p.clone().add(new T.Vector3(Math.cos(a) * q * 0.3, Math.random() * 0.2, Math.sin(a) * q * 0.3)), new T.Vector3(Math.cos(a) * q, 0.25 + Math.random() * 0.5, Math.sin(a) * q), color, tam * (0.7 + Math.random() * 0.7), dura * (0.7 + Math.random() * 0.6), sube) } }
  /** Fogonazo de boca: estrella que mira a la cámara y se apaga en una décima. */
  private estrella(p: T.Vector3, color: number, tam: number, dura = 0.11) {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(color) }, k: { value: 0 }, g: { value: Math.random() * 6 } }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; uniform float k; uniform float g; varying vec2 q; void main(){ float r=length(q), a=atan(q.y,q.x)+g; float p=pow(abs(cos(a*2.5)),14.)*.8+pow(abs(cos(a*1.5+1.)),30.); float v=(1.-smoothstep(0.,.28,r))*1.6+p*(1.-smoothstep(.1,1.,r)); v*=1.-k; if(v<.01) discard; gl_FragColor=vec4(mix(c,vec3(1.),(1.-smoothstep(0.,.25,r))*.8)*v*2.4,1.); }' }))
    m.position.copy(p); m.quaternion.copy(this.camara.quaternion); m.scale.setScalar(tam); m.renderOrder = 13; this.escena.add(m); this.destellos.push({ m, t: 0, dura })
  }
  /** Chispas que rebotan hacia quien dispara, abiertas en abanico. */
  private rebote(p: T.Vector3, dir: T.Vector3, n: number, v: number, color: number) { for (let k = 0; k < Math.round(n * this.perfil.chispas); k++) { const f = v * (0.4 + Math.random()); this.fx.soltar(p, dir.clone().multiplyScalar(-f * 0.7).add(new T.Vector3((Math.random() - 0.5) * f, Math.random() * f * 0.8, (Math.random() - 0.5) * f)), color, 0.05 + Math.random() * 0.07, 0.25 + Math.random() * 0.4, -10) } }
  /** Impulso al muelle del standee, en la dirección del golpe vista desde la cámara. */
  private empujar(f: Ficha3D, d: T.Vector3, k: number) { const c = Math.cos(this.azimut), s = Math.sin(this.azimut); f.osc.vz -= (d.x * c - d.z * s) * k * 0.55; f.osc.vx += (d.x * s + d.z * c) * k * 0.4 }
  /** Quemadura que se enfría despacio en el suelo. */
  private quemar(p: T.Vector3, r: number, dura = 16, crater = false) {
    if (!this.perfil.detalle) return
    const m = new T.Mesh(new T.PlaneGeometry(r * 2.2, r * 2.2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: this.mats.sombra.map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }))
    m.position.set(p.x, this.altura(p.x + 15, p.z + 11) + 0.02, p.z); m.rotation.y = Math.random() * 6; this.escena.add(m)
    let piedras: T.Group | undefined
    if (crater) {
      // Borde de cascotes levantados: el cráter se lee también cuando ya se ha ido el humo.
      const t = new Taller(), n = this.perfil.detalle > 1 ? 22 : 10
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + Math.random() * 0.3, q = r * (0.42 + Math.random() * 0.2), s = 0.03 + Math.random() * 0.06; t.mas('piedra', cascote(Math.random, s), en(Math.cos(a) * q, s * 0.4, Math.sin(a) * q, Math.random() * 3, Math.random() * 3)) }
      piedras = t.terminar(this.mats); piedras.position.copy(m.position); this.escena.add(piedras)
    }
    this.quemas.push({ m, t: 0, dura, piedras })
    if (this.quemas.length > 16) this.borrarQuema(this.quemas.shift()!)
  }
  /** Lanza el proyectil y devuelve cuánto tarda en llegar, para sincronizar el daño. */
  private disparar(x: Extract<Animacion, { t: 'disparo' }>): number {
    const a = this.fichas.get(x.de), b = this.fichas.get(x.a), e = ESTILO[x.estilo]
    if (!a || !b || this.dormida) return 0
    this.encarar(a, b.g.position)
    const de = a.g.position.clone().setY(a.g.position.y + this.boca(a)), hasta = b.g.position.clone().setY(b.g.position.y + this.boca(b) * 0.88), dir = hasta.clone().sub(de).normalize()
    this.empujar(a, dir, -2.5)
    // Cada disparo sacude el arma; al acabar la ráfaga, recarga.
    for (let k = 0; k < (x.estilo === 'fuego' ? 1 : e.tiros); k++) this.luego(k * 0.085, () => a.anim?.gesto('disparo', x.estilo === 'laser' ? 1.3 : 1))
    if (a.anim?.dura('recarga')) this.luego(1.25, () => { if (!a.caida) a.anim?.gesto('recarga') })
    this.planoAccion(a, b, 1.9)
    if (x.estilo === 'fuego') {
      // Cono térmico: blanco en la boquilla, naranja en el vuelo y humo negro al enfriarse.
      const l = de.distanceTo(hasta), por = Math.max(3, Math.round(8 * this.perfil.chispas)), lado = new T.Vector3(-dir.z, 0, dir.x)
      for (let k = 0; k < 20; k++) this.luego(k * 0.032, () => {
        for (let q = 0; q < por; q++) { const ab = (Math.random() - 0.5) * 2, v = dir.clone().multiplyScalar((l / 0.4) * (0.75 + Math.random() * 0.4)).addScaledVector(lado, ab * l * 0.42).add(new T.Vector3(0, Math.random() * 1.1 - 0.5, 0)), e2 = Math.abs(ab); this.fx.soltar(de.clone().addScaledVector(dir, 0.3), v, e2 < 0.25 ? 0xfff0c0 : e2 < 0.6 ? 0xffa030 : 0xff5a14, 0.26 + e2 * 0.4 + Math.random() * 0.2, 0.34 + Math.random() * 0.22, 1.5) }
        if (k % 2) this.humear(de.clone().lerp(hasta, 0.6 + Math.random() * 0.5), 2, 0x1b1715, 0.8, 1.4, 1.4)
        this.fogonazo(de.clone().lerp(hasta, 0.7), 0xff7a26, 42)
      })
      this.luego(0.5, () => { this.quemar(b.g.position, 1.1); this.chispas(hasta, 18, 2.6, 0xff8a30, 0.1, 1, 2) })
      return 0.55
    }
    for (let k = 0; k < e.tiros; k++) this.luego(k * 0.085, () => {
      const largo = x.estilo === 'explosion' ? 0.05 : x.estilo === 'laser' ? 2.2 : x.estilo === 'bala' ? 1.1 : 0.4
      const m = new T.Mesh(new T.CapsuleGeometry(e.grueso, largo, 4, 8).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(e.trazo).multiplyScalar(this.alta ? 3.2 : 1.2), transparent: true, blending: T.AdditiveBlending }))
      const jit = new T.Vector3((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.35), fin = hasta.clone().add(jit), boca = de.clone().addScaledVector(dir, 0.45)
      m.position.copy(de); m.lookAt(fin); this.escena.add(m)
      this.estrella(boca, e.trazo, x.estilo === 'plasma' || x.estilo === 'explosion' ? 2.1 : 1.5); this.fx.soltar(boca, new T.Vector3(), e.trazo, x.estilo === 'plasma' ? 1.1 : 0.6, 0.1); this.chispas(boca, 6, 2.6, e.trazo, 0.1, 0.18, 0)
      if (x.estilo === 'bala') { this.humear(boca, 1, 0x5a5650, 0.35, 0.8); this.fx.soltar(de, new T.Vector3(-dir.z * 1.6, 2.2, dir.x * 1.6), 0xc79a4b, 0.07, 0.6, -9) }
      this.fogonazo(de, e.trazo, 30)
      this.trazos.push({ m, de: de.clone(), a: fin, t: 0, dura: e.vuelo * (0.6 + de.distanceTo(fin) / 14), arco: x.estilo === 'explosion' ? 2.6 : 0, estela: x.estilo === 'laser' ? 0 : e.trazo, fin: () => {
        if (x.estilo === 'explosion') {
          const s = b.g.position.clone(); s.y += 0.25; const radio = b.r + Math.max(1, x.radio)
          this.fx.soltar(s, new T.Vector3(), 0xfff2cc, 3.2, 0.16); this.chispas(s, 60, 8, 0xff9a3c, 0.13, 0.9, -11); this.fx.rafaga(s, 16, 2.6, 0xff7a20, 0.9, 0.42, 1); this.fx.rafaga(s, 8, 1.4, 0xffe2a8, 0.7, 0.22, 0)
          this.humear(s, this.alta ? 16 : 7, 0x2b2623, 1.3, 2.1, 0.9); this.anillo(b.g.position, 0xffa040, radio, 0.75); this.quemar(b.g.position, radio * 0.85, 48, true); this.estrella(s, 0xffd9a0, 5, 0.2); this.fogonazo(s, 0xffa040, 120); this.temblor = 0.42
          for (const o of this.fichas.values()) { const d = o.g.position.clone().sub(b.g.position), l = d.length(); if (o.g.visible && l < radio + 2) this.empujar(o, l > 0.1 ? d.normalize() : dir, 9 / (1 + l)) }
        } else { this.rebote(fin, dir, x.estilo === 'plasma' ? 18 : 13, x.estilo === 'plasma' ? 3.4 : 5.5, e.impacto); this.chispas(fin, x.estilo === 'plasma' ? 14 : 5, 2.6, e.impacto, 0.1, 0.4); this.quemar(b.g.position.clone().addScaledVector(dir, 0.5 + Math.random() * 0.7).add(new T.Vector3((Math.random() - 0.5) * 0.7, 0, (Math.random() - 0.5) * 0.7)), x.estilo === 'plasma' ? 0.55 : 0.2, 30); this.fx.soltar(fin, new T.Vector3(), e.impacto, x.estilo === 'plasma' ? 1.5 : 0.6, 0.12); if (x.estilo === 'plasma' || x.estilo === 'psi') this.anillo(b.g.position, e.impacto, 1.3, 0.5); else this.humear(fin, 1, 0x4a4540, 0.45, 0.8); this.fogonazo(fin, e.impacto, 26); this.empujar(b, dir, 2.4) }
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
  private asentar() { for (const f of this.fichas.values()) { f.ruta = null; f.anim?.levantar(); f.anim?.fondo('reposo'); f.rumbo = f.rumboMeta; f.g.position.copy(f.destino); f.alza = f.alzaMeta; f.golpe = f.destello = f.giro = 0; f.osc = { x: 0, z: 0, vx: 0, vz: 0 }; f.antes.copy(f.g.position); const caido = this.p?.unidades.find((u) => u.id === f.id)?.caida; if (caido) { f.caida = 1; f.g.visible = false } } }

  /** Quita de golpe proyectiles, ondas y destellos a medias. */
  private apagarEfectos() {
    this.pendientes = []
    for (const x of [...this.trazos, ...this.anillos, ...this.destellos]) { this.escena.remove(x.m); x.m.geometry.dispose(); (x.m.material as T.Material).dispose() }
    this.trazos = []; this.anillos = []; this.destellos = []; this.destelloLuz.intensity = 0; this.temblor = 0; this.corto = null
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
        f.g.position.y += Math.sin(f.ruta.t * Math.PI) * ((f.anim ? 0.01 : 0.16) + Math.abs(pts[0].y - pts[pts.length - 1].y) * 0.5)
        f.anim?.fondo('mover')
        if (f.ruta.t >= 1) { f.ruta = null; f.anim?.fondo('reposo'); f.g.position.copy(f.destino); this.humear(f.destino.clone().setY(f.destino.y + 0.05), 4, 0x6e6455, 0.5, 0.8, 0.1) }
        mueve = true
      }
      if (f.ruta && f.mini) { const { pts } = f.ruta, i = Math.min(pts.length - 2, Math.floor(f.ruta.t * (pts.length - 1))); this.encarar(f, pts[i + 1]) }
      const gira = Math.atan2(Math.sin(f.rumboMeta - f.rumbo), Math.cos(f.rumboMeta - f.rumbo)); if (Math.abs(gira) > 0.004) { f.rumbo += gira * Math.min(1, dt * 9); if (f.mini) mueve = true } else f.rumbo = f.rumboMeta
      if (Math.abs(f.alza - f.alzaMeta) > 0.002) { f.alza += (f.alzaMeta - f.alza) * Math.min(1, dt * 11); mueve = true }
      f.cuerpo.position.set(f.golpe ? Math.sin(this.tiempo * 70) * 0.06 * f.golpe : 0, f.alza + (f.activa && this.alta ? Math.sin(this.tiempo * 2.4) * 0.025 : 0), 0)
      // El acrílico cede con la inercia del movimiento y con cada impacto, y vuelve a su sitio.
      const o = f.osc
      if (dt > 0) {
        const dx = (f.g.position.x - f.antes.x) / dt, dz = (f.g.position.z - f.antes.z) / dt, co = Math.cos(this.azimut), se = Math.sin(this.azimut); f.antes.copy(f.g.position)
        const mx = f.ruta ? T.MathUtils.clamp((dx * se + dz * co) * -0.035, -0.32, 0.32) : 0, mz = f.ruta ? T.MathUtils.clamp((dx * co - dz * se) * 0.035, -0.32, 0.32) : 0, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n
        if (Math.abs(o.x - mx) + Math.abs(o.z - mz) + Math.abs(o.vx) + Math.abs(o.vz) > 0.004) { for (let i = 0; i < n; i++) { o.vx += (-(o.x - mx) * 130 - o.vx * 7) * h; o.vz += (-(o.z - mz) * 130 - o.vz * 7) * h; o.x = T.MathUtils.clamp(o.x + o.vx * h, -0.6, 0.6); o.z = T.MathUtils.clamp(o.z + o.vz * h, -0.6, 0.6) } mueve = true } else if (!f.ruta) o.x = o.z = o.vx = o.vz = 0
      }
      if (f.golpe) { f.golpe = Math.max(0, f.golpe - dt * 3.2); mueve = true }
      if (f.destello) { f.destello = Math.max(0, f.destello - dt * 2.6); const b = (f.impreso.userData.brillo as number | undefined) ?? BRILLO, k = f.destello; f.cara.emissive.set(0xff3a1a); f.cara.emissiveIntensity = k * 0.9; f.impreso.emissive.setRGB(1, 1 - k * 0.75, 1 - k * 0.88); f.impreso.emissiveIntensity = b + k * 2.4; mueve = true }
      if (f.giro) { f.giro = Math.max(0, f.giro - dt * 2.1); mueve = true }
      // La figura se desploma, levanta polvo y la peana se retira.
      if (f.caida > 0 && f.caida < 1) { f.caida = Math.min(1, f.caida + dt * 0.62); const k = suave(Math.max(0, (f.caida - 0.72) / 0.28)); f.cuerpo.scale.setScalar(1 - k * 0.98); if (f.caida >= 1) f.g.visible = false; mueve = true }
      if (f.anim?.activo && f.g.visible) mueve = true
      if (mueve) { vivo = true; this.r.shadowMap.needsUpdate = true }
    }
    for (const x of this.trazos) { x.t = Math.min(1, x.t + dt / x.dura); x.m.position.lerpVectors(x.de, x.a, x.t); x.m.position.y += Math.sin(x.t * Math.PI) * x.arco; if (x.estela) { this.fx.soltar(x.m.position.clone(), new T.Vector3(0, 0.15, 0), x.estela, x.arco ? 0.3 : 0.17, x.arco ? 0.4 : 0.2); if (x.arco) this.humear(x.m.position, 1, 0x4a443e, 0.3, 0.7, 0.2) } if (x.t >= 1) { this.escena.remove(x.m); x.m.geometry.dispose(); (x.m.material as T.Material).dispose(); x.fin() } vivo = true }
    this.trazos = this.trazos.filter((x) => x.t < 1)
    for (const x of this.anillos) { x.t += dt / x.dura; x.m.material.uniforms.k.value = Math.min(1, x.t); if (x.t >= 1) { this.escena.remove(x.m); x.m.geometry.dispose(); x.m.material.dispose() } vivo = true }
    this.anillos = this.anillos.filter((x) => x.t < 1)
    if (this.destelloLuz.intensity > 0.1) { this.destelloLuz.intensity *= Math.pow(0.0006, dt); vivo = true } else this.destelloLuz.intensity = 0
    for (const e of [this.fx, this.humo]) if (e.vivas) { e.avanzar(dt); vivo = true }
    for (const q of this.quemas) { q.t += dt; const k = 1 - T.MathUtils.smoothstep(q.t, q.dura * 0.6, q.dura); q.m.material.opacity = 0.8 * k; q.piedras?.scale.setScalar(Math.max(0.01, k)) }
    if (this.quemas.some((q) => q.t >= q.dura)) { this.quemas.filter((q) => q.t >= q.dura).forEach((q) => this.borrarQuema(q)); this.quemas = this.quemas.filter((q) => q.t < q.dura); this.sucio = true }
    for (const d of this.destellos) { d.t += dt; d.m.material.uniforms.k.value = Math.min(1, d.t / d.dura); if (d.t >= d.dura) { this.escena.remove(d.m); d.m.geometry.dispose(); d.m.material.dispose() } vivo = true }
    this.destellos = this.destellos.filter((d) => d.t < d.dura)
    if (this.corto && this.tiempo > this.corto.hasta) { const c = this.corto; this.corto = null; this.volar(c.objetivo, c.camara, false, 0.9); this.encuadre = c.encuadre }
    if (this.vuelo) { const v = this.vuelo; v.t = Math.min(1, v.t + dt / v.dura); const k = suave(v.t); this.mando.target.lerpVectors(v.desde, v.hasta, k); this.camara.position.lerpVectors(v.camDe, v.camA, k); if (v.t >= 1) this.vuelo = null; vivo = true }
    if (this.pov) { if (this.moverPov(Math.min(0.25, real))) vivo = true } else if (this.mando.update(dt)) vivo = true
    // En reposo se dibuja a ritmo bajo; sin nada que mover, no se dibuja.
    const quieto = !this.pov && !(this.alta && (this.visual.atmosfera || this.p?.activa)), ambiente = (!quieto || this.capas.anima) && this.tiempo - this.ultimo > (this.capas.anima ? 0.022 : 0.04)
    if (vivo || this.sucio || ambiente) this.pintar()
    if (this.adapta && vivo && real < 0.5) this.vigilar(real)
  }
  /** Si en movimiento no se llega a unos 28 fotogramas por segundo, se dibuja con menos puntos. */
  private vigilar(real: number) {
    this.suma += real
    if (++this.medidos < 45) return
    const media = this.suma / this.medidos
    this.medidos = this.suma = 0
    // Primero se renuncia a la oclusión, que es lo más caro; después, a resolución.
    if (media > 0.036 && this.perfil.oclusion && !this.sinOclusion) { this.sinOclusion = true; this.medir() }
    else if (media > 0.036 && this.perfil.volumen && !this.sinAire) { this.sinAire = true; this.medir() }
    else if (media > 0.036 && this.rebaja > 0.5) { this.rebaja = Math.max(0.5, this.rebaja * 0.8); this.medir() }
  }
  pintar() {
    this.sucio = false; this.ultimo = this.tiempo
    this.capas.tiempo.value = this.tiempoGpu.value = this.tiempo
    if (this.vida.grupo.visible) this.vida.animar(this.tiempo)
    this.braseros.forEach((l, i) => { l.intensity = 13 + Math.sin(this.tiempo * 7 + i * 2) * 1.8 + Math.sin(this.tiempo * 17 + i) * 1.4 })
    this.orientar(); this.focales.ajustar(this.camara, !!this.pov)
    for (const f of this.fichas.values()) if (f.g.visible) this.posar(f)
    // Los esqueletos avanzan al ritmo al que se dibuja. Con movimiento reducido solo se ven los gestos, no la respiración.
    const da = Math.min(0.12, Math.max(0, this.tiempo - this.tiempoAnim)); this.tiempoAnim = this.tiempo
    for (const f of this.fichas.values()) if (f.anim && f.g.visible && f.fijo.visible && f.mini!.visible && (!this.quieta || f.anim.activo)) f.anim.avanzar(da)
    // Desde arriba, el cristal y su haz se apartan para leer el número.
    for (const g of this.objetivos.children) for (const c of g.children) if (c.userData.alto) c.visible = this.polar > 0.3
    // Luz de contra: siempre desde el lado opuesto a la cámara, para recortar las siluetas.
    const cp = this.camara.position, o = this.mando.target
    this.contra.position.set(o.x - Math.sin(this.azimut) * 20, 3.6, o.z - Math.cos(this.azimut) * 20); this.contra.target.position.copy(o)
    for (const l of this.nave.lados) l.g.visible = !!this.pov || (l.eje === 'x' ? cp.x : cp.z) * l.s < 26
    if (this.pov && this.revelado) { this.revelado.campo = 0 } else if (this.revelado) { const d = cp.distanceTo(o); this.revelado.foco = d; this.revelado.campo = this.perfil.oclusion ? T.MathUtils.lerp(1, 0.3, T.MathUtils.smoothstep(d, 16, 44)) * T.MathUtils.smoothstep(this.polar, 0.25, 0.6) : 0 }
    const t = this.temblor, off = t > 0.01 ? new T.Vector3((Math.random() - 0.5) * t, (Math.random() - 0.5) * t, (Math.random() - 0.5) * t) : null
    if (off) { this.camara.position.add(off); this.temblor *= 0.86; this.sucio = true }
    if (this.revelado) this.revelado.pintar(this.escena, this.camara, this.tiempo); else this.r.render(this.escena, this.camara)
    if (off) this.camara.position.sub(off)
    const w = this.lienzo.clientWidth, h = this.lienzo.clientHeight, v = new T.Vector3()
    if (this.pov) this.pov.marcar(this.marcas, (id) => { const f = this.fichas.get(id); return f && f.g.visible ? { pies: f.g.position, alto: GROSOR + f.alto, r: f.r } : null }, this.camara, w, h, (id) => this.oye.onToque({ punto: { x: 0, y: 0 }, unidad: id, pieza: null, objetivo: null }))
    for (const e of this.etiquetas) { if (e.mide) e.el.style.fontSize = `${Math.max(12, Math.min(44, (e.mide * h) / (2 * Math.tan((this.camara.fov * Math.PI) / 360) * this.camara.position.distanceTo(e.p)))).toFixed(1)}px`; v.copy(e.p).project(this.camara); e.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`; e.el.hidden = v.z > 1 || (!!this.pov && e.el.className === 'rotulo') }
    for (const [id, el] of this.placas) {
      const f = this.fichas.get(id)
      el.hidden = !!this.pov
      if (!f || this.pov) continue
      // De lejos solo se escriben las heridas: el nombre taparía a los vecinos.
      el.toggleAttribute('data-mini', this.escala.value / this.r.getPixelRatio() / this.camara.position.distanceTo(f.g.position) < 25)
      v.set(0, f.pie.visible ? 1.04 : 0, 0); if (f.pie.visible) f.pie.localToWorld(v); else v.copy(f.g.position).setY(f.g.position.y + (this.esculpida(f) && f.mini!.visible ? GROSOR + Math.min(f.alto, f.molde!.ficha.ojo + 0.55) : 0.5)); v.project(this.camara)
      // La placa nunca sale del tablero ni tapa su borde.
      const an = el.offsetWidth / 2 + 4, al = el.offsetHeight + 4
      el.style.transform = `translate(${T.MathUtils.clamp(((v.x + 1) / 2) * w, an, Math.max(an, w - an))}px, ${T.MathUtils.clamp(((1 - v.y) / 2) * h, al, h - 4)}px) translate(-50%, -100%)`
    }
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
    const u = this.rayo.intersectObjects([...this.fichas.values()].filter((f) => f.g.visible).filter((f) => f.id !== this.pov?.id).flatMap((f) => (f.pie.visible ? f.toques.slice(0, 2) : this.esculpida(f) && f.mini!.visible ? [f.toques[0], f.toques[2]] : [f.toques[0]])), false)[0]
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
    let inicio: { x: number; y: number; t: Toque; agarra: ReturnType<Oyentes['agarrable']>; movido: boolean; /** Del punto tocado al centro de la ficha */ dx: number; dy: number } | null = null, dedos = 0
    let larga = 0, derecho: { x: number; y: number } | null = null
    let mirando: { x: number; y: number; x0: number; y0: number } | null = null, pinza = 0
    const puntos = new Map<number, { x: number; y: number }>()
    const baja = (e: PointerEvent) => { if (this.pov) { e.stopImmediatePropagation(); puntos.set(e.pointerId, { x: e.clientX, y: e.clientY }); c.setPointerCapture(e.pointerId); mirando = puntos.size === 1 ? { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY } : null; pinza = 0; return } dedos++; clearTimeout(larga); if (e.button === 2) derecho = { x: e.clientX, y: e.clientY }; const t = this.apuntar(e); if (e.button || !t || dedos > 1) { inicio = null; return } const agarra = this.oye.agarrable(t); if (agarra) { this.mando.enabled = false; c.setPointerCapture(e.pointerId) } const f = agarra?.tipo === 'u' ? this.fichas.get(agarra.id) : null; inicio = { x: e.clientX, y: e.clientY, t, agarra, movido: false, dx: f ? f.destino.x + 15 - t.punto.x : 0, dy: f ? f.destino.z + 11 - t.punto.y : 0 }
      // Dejar el dedo quieto medio segundo equivale al clic derecho.
      if (e.pointerType !== 'mouse' && !agarra) larga = window.setTimeout(() => { if (inicio && !inicio.movido && dedos === 1) { const u = inicio.t.unidad; inicio = null; if (u) { navigator.vibrate?.(12); this.oye.onMenu(u, e.clientX, e.clientY) } } }, 480) }
    const mueve = (e: PointerEvent) => {
      if (this.pov) {
        if (puntos.has(e.pointerId)) puntos.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (puntos.size === 2) { const [a, b] = [...puntos.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinza) this.pov.optica(d / pinza); pinza = d; this.sucio = true }
        else if (mirando) { this.pov.girar(e.clientX - mirando.x, e.clientY - mirando.y); mirando.x = e.clientX; mirando.y = e.clientY; this.sucio = true }
        return
      }
      if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 7) { inicio.movido = true; clearTimeout(larga) }
      const t = this.apuntar(e)
      if (inicio?.agarra) { if (inicio.movido && t) this.oye.onArrastre(inicio.agarra, { x: Math.round((t.punto.x + inicio.dx) * 20) / 20, y: Math.round((t.punto.y + inicio.dy) * 20) / 20 }); return }
      if (e.pointerType === 'mouse' && !e.buttons) { this.oye.onCursor(t?.punto ?? null, t?.unidad ?? null); c.style.cursor = t?.unidad ? 'pointer' : '' }
    }
    const sube = (e: PointerEvent) => { if (this.pov || puntos.size) { const m = mirando; puntos.delete(e.pointerId); mirando = null; if (this.pov && m && Math.hypot(e.clientX - m.x0, e.clientY - m.y0) < 7) { const t = this.apuntar(e); if (t?.unidad) this.oye.onToque(t) } return } clearTimeout(larga); dedos = Math.max(0, dedos - 1); if (derecho && e.button === 2) { const d = derecho; derecho = null; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) { const t = this.apuntar(e); this.oye.onMenu(t?.unidad ?? null, e.clientX, e.clientY) } } const i = inicio; inicio = null; this.mando.enabled = true; if (!i) return; if (i.agarra && i.movido) this.oye.onArrastre(i.agarra, { x: NaN, y: NaN }); else if (!i.movido) this.oye.onToque(i.t) }
    const rueda = (e: WheelEvent) => { if (this.pov) { e.preventDefault(); e.stopImmediatePropagation(); this.pov.optica(e.deltaY < 0 ? 1.1 : 0.91); this.sucio = true } }
    c.addEventListener('wheel', rueda, { capture: true, passive: false })
    const cancela = () => { puntos.clear(); mirando = null; clearTimeout(larga); dedos = 0; inicio = null; this.mando.enabled = true }, sale = () => this.oye.onCursor(null, null)
    c.addEventListener('pointerdown', baja, { capture: true }); c.addEventListener('pointermove', mueve); c.addEventListener('pointerup', sube); c.addEventListener('pointercancel', cancela); c.addEventListener('pointerleave', sale)
    this.quitarEscuchas = () => { c.removeEventListener('wheel', rueda, { capture: true }); c.removeEventListener('pointerdown', baja, { capture: true }); c.removeEventListener('pointermove', mueve); c.removeEventListener('pointerup', sube); c.removeEventListener('pointercancel', cancela); c.removeEventListener('pointerleave', sale) }
  }
  /** Punto de pantalla de una posición del tablero: lo usan el tutorial y las pruebas. */
  enPantalla(q: Punto): { x: number; y: number } { const v = V3(q, 0.1).project(this.camara), c = this.lienzo.getBoundingClientRect(); return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height } }
  dispose() {
    this.cerrada = true
    this.lienzo.removeEventListener('webglcontextlost', this.perdido)
    cancelAnimationFrame(this.id)
    this.quitarEscuchas()
    this.pov?.soltar(); this.focales.dispose(); this.forja.dispose(); this.ro.disconnect(); this.mando.dispose(); this.capas.limpiar(); this.fx.dispose(); this.humo.dispose(); this.revelado?.dispose(); this.nave.dispose(); this.vida.dispose()
    this.escena.traverse((o) => { if (o instanceof T.Mesh || o instanceof T.Points) { o.geometry.dispose(); for (const m of [o.material].flat()) { const s = m as T.MeshStandardMaterial; for (const t of [s.map, s.normalMap, s.roughnessMap]) t?.dispose(); m.dispose() } } })
    this.entorno?.dispose(); this.ruido.dispose(); this.huella.mapa.dispose(); this.sol.shadow.dispose(); Object.values(this.mats).forEach((m) => (m as T.Material).dispose()); this.cantos.forEach((m) => m.dispose())
    this.recortes.forEach((k) => { k.mapa.dispose(); k.relieve?.dispose(); k.placa.dispose() })
    this.caras.forEach((t) => t.dispose()); this.geos.forEach((g) => g.dispose()); this.rotulos.replaceChildren()
    this.r.dispose()
    // Libera la memoria gráfica en el acto. En desarrollo no: el recambio en caliente reutiliza el lienzo.
    if (!import.meta.env.DEV) this.r.forceContextLoss()
  }
}
