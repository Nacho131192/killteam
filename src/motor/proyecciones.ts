/**
 * Vectores, áreas y plantillas del tablero, en pulgadas y sin saber nada de cómo se pintan.
 * El tablero 3D y el plano dibujan la misma lista de primitivas.
 */
import type { Arma } from '../tipos'
import { ALTO, ANCHO, costeRuta, distancia, distanciaPieza, enControl, primerCorte, separacion, type Disco, type Punto } from './geometria'
import { interpretarReglas } from './reglasArma'
import { agenteDe, alcanceMovimiento, armasDe, basicas, clases, congelada, costeTerreno, disco, movDe, otro, rasgo, unidad, validarDestino, vivas, type Partida, type Unidad } from './partida'
import { visionDe, vetoBlanco } from './asalto'

export type Estilo = 'mov' | 'movmal' | 'alcance' | 'tiro' | 'bloqueo' | 'area' | 'rafaga' | 'llama' | 'control' | 'amenaza' | 'apoyo' | 'rastro' | 'regla' | 'granada' | 'ia' | 'vida'
export type Primitiva =
  | { t: 'circulo'; x: number; y: number; r: number; e: Estilo; relleno?: boolean; trazos?: boolean }
  | { t: 'linea'; pts: Punto[]; e: Estilo; flecha?: boolean; trazos?: boolean; fluye?: boolean; ancho?: number }
  | { t: 'franja'; de: Punto; a: Punto; an: number; e: Estilo }
  | { t: 'texto'; x: number; y: number; s: string; e: Estilo }
  | { t: 'cruz'; x: number; y: number; e: Estilo }
export interface Mascara { n: number; m: number; celda: number; datos: Uint8Array; e: Estilo; e2?: Estilo }
export interface Capas { control: boolean; amenaza: boolean; alcance: boolean; rastro: boolean }
export const capasIniciales: Capas = { control: true, amenaza: false, alcance: true, rastro: true }

const borde = (d: Disco, hacia: Punto): Punto => { const l = distancia(d, hacia) || 1; return { x: d.x + ((hacia.x - d.x) / l) * d.r, y: d.y + ((hacia.y - d.y) / l) * d.r } }
export const pulgadas = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1).replace('.', ',')}"`

/** Zonas de un agente: control (1"), amenaza de carga y alcance de su arma más larga con límite. */
export function zonasDe(p: Partida, u: Unidad, c: Capas): Primitiva[] {
  const d = disco(p, u), ps: Primitiva[] = []
  if (!d || u.caida) return ps
  if (c.control) ps.push({ t: 'circulo', x: d.x, y: d.y, r: d.r + 1, e: 'control', relleno: true })
  // Cargar: Movimiento +2", y basta con acabar a 1" de la peana rival.
  if (c.amenaza) ps.push({ t: 'circulo', x: d.x, y: d.y, r: d.r + movDe(p, u) + 2 + 1, e: 'amenaza', trazos: true })
  return ps
}

/** Vector de movimiento: ruta, coste real con terreno y si se puede acabar ahí. */
export function vectorMovimiento(p: Partida, accion: string, ruta: Punto[], cursor: Punto | null) {
  // Una acción gratis se cierra sola al hacerla: por un instante puede no haber nadie activo.
  if (!p.activa) return { ps: [] as Primitiva[], coste: 0, max: 0, permiso: null, motivos: [] as string[], pts: ruta }
  const u = unidad(p, p.activa.unidad), r = agenteDe(p, u).peana / 50.8, pts = cursor && ruta.length ? [...ruta, cursor] : ruta
  const max = alcanceMovimiento(p, accion), ps: Primitiva[] = []
  if (!u.pos) return { ps, coste: 0, max, permiso: null, motivos: [] as string[], pts }
  ps.push({ t: 'circulo', x: u.pos.x, y: u.pos.y, r: max, e: 'mov', trazos: true })
  if (accion === 'cargar') for (const e of vivas(p, otro(u.lado))) { const d = disco(p, e); if (d && separacion({ ...u.pos, r }, d) <= max + 1) ps.push({ t: 'circulo', x: d.x, y: d.y, r: d.r + 1, e: 'area', relleno: true }) }
  if (pts.length < 2) return { ps, coste: 0, max, permiso: null, motivos: [] as string[], pts }
  const terreno = costeTerreno(p, u, pts), coste = costeRuta(pts) + terreno.extra, fin = pts[pts.length - 1], permiso = validarDestino(p, accion, u, fin, coste, pts), e: Estilo = permiso.ok ? 'mov' : 'movmal'
  ps.push({ t: 'linea', pts, e, flecha: true, fluye: true, ancho: 0.16 })
  pts.slice(1, -1).forEach((q) => ps.push({ t: 'circulo', x: q.x, y: q.y, r: 0.14, e, relleno: true }))
  ps.push({ t: 'circulo', x: fin.x, y: fin.y, r, e, relleno: true })
  ps.push({ t: 'texto', x: fin.x, y: fin.y - r - 0.5, s: `${coste}" de ${max}"`, e })
  return { ps, coste, max, permiso, motivos: terreno.motivos, pts }
}

/** Casillas alcanzables rodeando muros, enemigos y zonas de control. 1 = se pasa o acaba; 2 = carga válida. */
export function mascaraMovimiento(p: Partida, accion: string): Mascara | null {
  const u = p.activa && unidad(p, p.activa.unidad)
  return u ? (alcanzable(p, u, accion, alcanceMovimiento(p, accion))?.mascara ?? null) : null
}
export interface Alcanzable { mascara: Mascara; coste: Float32Array; previo: Int32Array; inicio: number }
/** Búsqueda de caminos sobre una rejilla de media pulgada. La usan la previsualización y la IA. */
export function alcanzable(p: Partida, u: Unidad, accion: string, max: number): Alcanzable | null {
  if (!congelada(p)) return buscar(p, u, accion, max)
  // Al pensar, el mismo camino se pregunta muchas veces.
  let m = caminos.get(p)
  if (!m) caminos.set(p, (m = new Map()))
  const k = `${u.id}|${accion}|${max}|${u.pos?.x}|${u.pos?.y}`
  if (!m.has(k)) m.set(k, buscar(p, u, accion, max))
  return m.get(k)!
}
const caminos = new WeakMap<Partida, Map<string, Alcanzable | null>>()
const suelos = new WeakMap<Partida['terreno'], Map<number, Int8Array>>()
/** Qué hay en cada casilla para una peana de ese radio: 1 libre, 2 muro o borde, 3+k sobre la pieza baja k. No cambia en la batalla. */
function sueloDe(terreno: Partida['terreno'], r: number, n: number, m: number, celda: number) {
  let g = suelos.get(terreno)
  if (!g) suelos.set(terreno, (g = new Map()))
  const ya = g.get(r)
  if (ya) return ya
  const muros = terreno.filter((z) => clases[z.tipo]?.tapa), bajos = bajosDe(terreno), s = new Int8Array(n * m)
  for (let id = 0; id < s.length; id++) {
    const q = { x: (id % n) * celda, y: ((id / n) | 0) * celda }
    if (q.x < r || q.y < r || q.x > ANCHO - r || q.y > ALTO - r || muros.some((z) => distanciaPieza(q, z) < r * 0.9)) { s[id] = 2; continue }
    const k = bajos.findIndex((z) => distanciaPieza(q, z) === 0)
    s[id] = k >= 0 ? 3 + k : 1
  }
  g.set(r, s)
  return s
}
const bajosDe = (t: Partida['terreno']) => t.filter((z) => clases[z.tipo] && !clases[z.tipo].tapa && z.tipo !== 'alambre')
function buscar(p: Partida, u: Unidad, accion: string, max: number): Alcanzable | null {
  if (!u.pos || !basicas.find((b) => b.id === accion)?.mueve) return null
  const celda = 0.5, n = ANCHO / celda + 1, m = ALTO / celda + 1, r = agenteDe(p, u).peana / 50.8
  const enemigos = vivas(p, otro(u.lado)).map((e) => disco(p, e)).filter((x): x is Disco => !!x), otros = p.unidades.filter((x) => !x.caida && x.id !== u.id).map((x) => disco(p, x)).filter((x): x is Disco => !!x)
  const vuela = rasgo(p, u, 'vuela'), libre = accion === 'cargar' || accion === 'retroceder', coste = new Float32Array(n * m).fill(Infinity), datos = new Uint8Array(n * m), previo = new Int32Array(n * m).fill(-1)
  const fijo = sueloDe(p.terreno, r, n, m, celda), bajos = bajosDe(p.terreno)
  // Cada casilla se examina una sola vez: 0 sin mirar, 1 libre, 2 bloqueada, 3+ sobre terreno bajo.
  const suelo = new Int8Array(n * m)
  const mirar = (id: number) => {
    if (suelo[id]) return suelo[id]
    const x = (id % n) * celda, y = ((id / n) | 0) * celda
    if (fijo[id] === 2 || (!libre && enemigos.some((e) => enControl({ x, y, r }, e, p.terreno, clases)))) return (suelo[id] = 2)
    return (suelo[id] = fijo[id])
  }
  // Volando no hay camino que buscar: cuenta la distancia en línea recta.
  if (vuela) for (let id = 0; id < coste.length; id++) { const q = { x: (id % n) * celda, y: ((id / n) | 0) * celda }, k = Math.hypot(q.x - u.pos.x, q.y - u.pos.y); if (k <= max && mirar(id) !== 2) coste[id] = k }
  const i0 = Math.round(u.pos.x / celda), j0 = Math.round(u.pos.y / celda), inicio = j0 * n + i0
  coste[inicio] = Math.hypot(i0 * celda - u.pos.x, j0 * celda - u.pos.y)
  if (mirar(inicio) === 2) suelo[inicio] = 1
  // Montículo binario de casillas por coste.
  const cola: number[] = vuela ? [] : [inicio], menor = (a: number, b: number) => coste[cola[a]] < coste[cola[b]]
  const sube = (i: number) => { while (i > 0) { const q = (i - 1) >> 1; if (!menor(i, q)) break; [cola[i], cola[q]] = [cola[q], cola[i]]; i = q } }
  const saca = () => { const x = cola[0], f = cola.pop()!; if (cola.length) { cola[0] = f; let i = 0; for (;;) { let k = i; const a = 2 * i + 1; if (a < cola.length && menor(a, k)) k = a; if (a + 1 < cola.length && menor(a + 1, k)) k = a + 1; if (k === i) break; [cola[i], cola[k]] = [cola[k], cola[i]]; i = k } } return x }
  const hecha = new Uint8Array(n * m)
  while (cola.length) {
    const id = saca()
    if (hecha[id]) continue
    hecha[id] = 1
    const i = id % n, j = (id / n) | 0, aqui = suelo[id]
    for (const [di, dj] of VECINOS) {
      const a = i + di, b = j + dj
      if (a < 0 || b < 0 || a >= n || b >= m) continue
      const k = b * n + a
      if (hecha[k]) continue
      let nc = coste[id] + Math.hypot(di, dj) * celda
      if (nc > max + 0.02 || nc >= coste[k] - 1e-6) continue
      const z = mirar(k)
      if (z === 2) continue
      // Subirse a terreno bajo cuesta trepar; al Correr no se puede.
      if (z > 2 && z !== aqui) { if (accion === 'correr') continue; nc += Math.max(2, Math.ceil(clases[bajos[z - 3].tipo].alto)); if (nc > max + 0.02 || nc >= coste[k] - 1e-6) continue }
      coste[k] = nc
      previo[k] = id
      cola.push(k)
      sube(cola.length - 1)
    }
  }
  const salvo = Math.ceil((max + 1) / celda), j1 = Math.max(0, j0 - salvo), j2 = Math.min(m - 1, j0 + salvo), i1 = Math.max(0, i0 - salvo), i2 = Math.min(n - 1, i0 + salvo)
  for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
    const id = j * n + i
    if (coste[id] === Infinity) continue
    const q = { x: (id % n) * celda, y: ((id / n) | 0) * celda, r }, encima = enemigos.some((e) => enControl(q, e, p.terreno, clases)), choca = otros.some((o) => distancia(q, o) < r + o.r)
    datos[id] = choca || (accion === 'retroceder' && encima) ? 0 : accion === 'cargar' ? (encima ? 2 : 1) : 1
  }
  return { mascara: { n, m, celda, datos, e: 'mov', e2: 'area' }, coste, previo, inicio }
}
const VECINOS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]]
/** Ruta en tramos rectos hasta una casilla, simplificada: recta si se puede, o rodeando lo justo. */
export function rutaHasta(p: Partida, u: Unidad, accion: string, a: Alcanzable, id: number): Punto[] | null {
  const pt = (k: number): Punto => ({ x: (k % a.mascara.n) * a.mascara.celda, y: ((k / a.mascara.n) | 0) * a.mascara.celda }), fin = pt(id)
  const vale = (r: Punto[]) => validarDestino(p, accion, u, fin, costeRuta(r) + costeTerreno(p, u, r).extra, r).ok && (rasgo(p, u, 'vuela') || !cruzaMuro(p, r, agenteDe(p, u).peana / 50.8))
  const recta = [u.pos!, fin]
  if (vale(recta)) return recta
  const paso: Punto[] = []
  for (let k = id; k !== -1 && k !== a.inicio; k = a.previo[k]) paso.unshift(pt(k))
  // Uno o dos puntos de giro bastan casi siempre; cada tramo se redondea hacia arriba.
  for (const q of paso) { const r = [u.pos!, q, fin]; if (vale(r)) return r }
  for (let i = 0; i < paso.length; i += 2) for (let j = i + 2; j < paso.length; j += 2) { const r = [u.pos!, paso[i], paso[j], fin]; if (vale(r)) return r }
  return null
}
const cruzaMuro = (p: Partida, r: Punto[], radio: number) => p.terreno.some((z) => clases[z.tipo]?.tapa && r.slice(1).some((b, i) => { for (let k = 0; k <= 10; k++) if (distanciaPieza({ x: r[i].x + ((b.x - r[i].x) * k) / 10, y: r[i].y + ((b.y - r[i].y) * k) / 10 }, z) < radio * 0.85) return true; return primerCorte(r[i], b, z) !== null }))

/** Campo de tiro: lo que el agente ve dentro del alcance del arma. */
export function mascaraTiro(p: Partida, u: Unidad, w: Arma): Mascara | null {
  const d = disco(p, u)
  if (!d) return null
  const celda = 0.5, n = ANCHO / celda + 1, m = ALTO / celda + 1, datos = new Uint8Array(n * m), alcance = interpretarReglas(w.reglas).alcance ?? 99
  const tapan = p.terreno.filter((z) => clases[z.tipo]?.tapa)
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const q = { x: i * celda, y: j * celda }
    if (distancia(d, q) - d.r <= alcance && !tapan.some((z) => primerCorte(d, q, z) !== null)) datos[j * n + i] = 1
  }
  return { n, m, celda, datos, e: 'alcance' }
}

/** Línea central y tangentes a la peana del blanco, con el punto exacto donde cada una se corta. */
export function lineasTiro(p: Partida, yo: Unidad, u: Unidad) {
  const a = disco(p, yo), b = disco(p, u)
  if (!a || !b) return []
  const ang = Math.atan2(b.y - a.y, b.x - a.x), perp = { x: -Math.sin(ang), y: Math.cos(ang) }, tapan = p.terreno.filter((z) => clases[z.tipo]?.tapa)
  return [0, -1, 1].map((k) => {
    const fin = { x: b.x + perp.x * b.r * 0.95 * k, y: b.y + perp.y * b.r * 0.95 * k }
    const cortes = tapan.map((z) => primerCorte(a, fin, z)).filter((t): t is number => t !== null), t = cortes.length ? Math.min(...cortes) : 1
    return { central: k === 0, libre: !cortes.length, fin, corte: { x: a.x + (fin.x - a.x) * t, y: a.y + (fin.y - a.y) * t } }
  })
}

/**
 * Previsualización de un arma. Las plantillas siguen la regla escrita: Área y Ráfaga se miden desde el blanco primario.
 * La franja de los lanzallamas es una ayuda visual entre el portador y ese blanco, no una plantilla de juego.
 */
export function plantillaArma(p: Partida, yo: Unidad, w: Arma, blanco: Unidad | null): Primitiva[] {
  const a = disco(p, yo), r = interpretarReglas(w.reglas), ps: Primitiva[] = []
  if (!a) return ps
  if (r.alcance) { ps.push({ t: 'circulo', x: a.x, y: a.y, r: a.r + r.alcance, e: 'alcance', trazos: true }); ps.push({ t: 'texto', x: a.x, y: a.y - a.r - r.alcance + 0.1, s: `Alcance ${r.alcance}"`, e: 'alcance' }) }
  if (!blanco) {
    for (const u of vivas(p, otro(yo.lado))) { const b = disco(p, u); if (!b) continue; const no = vetoBlanco(p, yo, w, u); ps.push({ t: 'linea', pts: [borde(a, b), borde(b, a)], e: no ? 'bloqueo' : 'tiro', trazos: !!no, ancho: 0.06 }) }
    return ps
  }
  const b = disco(p, blanco)
  if (!b) return ps
  const no = vetoBlanco(p, yo, w, blanco), v = visionDe(p, yo, blanco), rayos = lineasTiro(p, yo, blanco), llama = !!r.rafaga && !!r.alcance && r.saturacion
  if (llama && !no) ps.push({ t: 'franja', de: borde(a, b), a: { x: b.x, y: b.y }, an: b.r + 0.35, e: 'llama' })
  for (const l of rayos) {
    if (l.central) continue
    ps.push({ t: 'linea', pts: [{ x: a.x, y: a.y }, l.corte], e: l.libre ? 'tiro' : 'bloqueo', trazos: true, ancho: 0.05 })
    if (!l.libre) ps.push({ t: 'cruz', ...l.corte, e: 'bloqueo' })
  }
  ps.push({ t: 'linea', pts: [borde(a, b), borde(b, a)], e: no ? 'bloqueo' : 'tiro', flecha: true, fluye: !no, ancho: 0.15 })
  if (r.area) { ps.push({ t: 'circulo', x: b.x, y: b.y, r: b.r + r.area, e: 'area', relleno: true }); ps.push({ t: 'texto', x: b.x, y: b.y + b.r + r.area + 0.7, s: `Área ${r.area}"`, e: 'area' }) }
  if (r.rafaga) { ps.push({ t: 'circulo', x: b.x, y: b.y, r: b.r + r.rafaga, e: 'rafaga', relleno: true }); ps.push({ t: 'texto', x: b.x, y: b.y + b.r + r.rafaga + 0.7, s: `Ráfaga ${r.rafaga}"`, e: 'rafaga' }) }
  if (r.devastadoraRadio) ps.push({ t: 'circulo', x: b.x, y: b.y, r: b.r + r.devastadoraRadio, e: 'area', trazos: true })
  const alcanzados = r.area || r.rafaga ? p.unidades.filter((u) => { const d = !u.caida && u.id !== blanco.id && u.id !== yo.id && disco(p, u); return d && separacion(b, d) <= (r.area ?? r.rafaga)! && (r.area ? true : u.lado !== yo.lado && !vetoBlanco(p, yo, w, u)) }) : []
  for (const u of alcanzados) { const d = disco(p, u)!; ps.push({ t: 'circulo', x: d.x, y: d.y, r: d.r + 0.22, e: 'area' }) }
  const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  ps.push({ t: 'texto', ...medio, s: `${pulgadas(Math.round((v?.distancia ?? 0) * 10) / 10)}${no ? '' : v?.cubierto ? ', a cubierto' : v?.ofuscado ? ', ofuscado' : ''}`, e: no ? 'bloqueo' : 'tiro' })
  return ps
}
/** Enemigos al alcance del cuerpo a cuerpo y amigos que apoyan. */
export function plantillaLucha(p: Partida, yo: Unidad, blanco: Unidad | null): Primitiva[] {
  const a = disco(p, yo), ps: Primitiva[] = []
  if (!a) return ps
  ps.push({ t: 'circulo', x: a.x, y: a.y, r: a.r + 1, e: 'control', relleno: true })
  const b = blanco && disco(p, blanco)
  if (!b) return ps
  ps.push({ t: 'linea', pts: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], e: 'area', flecha: true, fluye: true, ancho: 0.2 })
  for (const u of vivas(p, yo.lado)) { const d = disco(p, u); if (d && u.id !== yo.id && separacion(d, b) <= 1) ps.push({ t: 'linea', pts: [{ x: d.x, y: d.y }, { x: b.x, y: b.y }], e: 'apoyo', trazos: true, ancho: 0.1 }) }
  return ps
}
/** Colocación de marcadores y granadas: alcance permitido y zona que ocuparán. */
export function plantillaColocar(desde: Punto | null, max: number | null, punto: Punto | null, radio: number, nombre: string): { ps: Primitiva[]; ok: boolean } {
  const ps: Primitiva[] = [], d = desde && punto ? distancia(desde, punto) : 0, ok = !punto || max === null || !desde || d <= max + 0.01
  if (desde && max !== null) ps.push({ t: 'circulo', x: desde.x, y: desde.y, r: max, e: 'granada', trazos: true })
  if (punto) {
    ps.push({ t: 'circulo', x: punto.x, y: punto.y, r: radio, e: ok ? 'granada' : 'movmal', relleno: true })
    if (desde && max !== null) ps.push({ t: 'linea', pts: [desde, punto], e: ok ? 'granada' : 'movmal', flecha: true, fluye: ok, ancho: 0.12 })
    ps.push({ t: 'texto', x: punto.x, y: punto.y - radio - 0.4, s: max !== null && desde ? `${nombre}, ${pulgadas(Math.round(d * 10) / 10)}` : nombre, e: ok ? 'granada' : 'movmal' })
  }
  return { ps, ok }
}
/** Lo que la IA va a hacer con el agente activo: por dónde irá, a quién apunta y qué objetivo busca. */
export function plantillaIntencion(p: Partida, quien: string, pasos: { t: string; ruta?: Punto[]; blanco?: string }[], meta?: string): Primitiva[] {
  const u = p.unidades.find((x) => x.id === quien), ps: Primitiva[] = []
  if (!u?.pos || u.caida) return ps
  const r = agenteDe(p, u).peana / 50.8
  let aqui: Punto = u.pos
  for (const x of pasos) {
    if (x.t === 'mover' && x.ruta && x.ruta.length > 1) { ps.push({ t: 'linea', pts: [aqui, ...x.ruta.slice(1)], e: 'ia', flecha: true, fluye: true, ancho: 0.13 }); aqui = x.ruta[x.ruta.length - 1]; ps.push({ t: 'circulo', x: aqui.x, y: aqui.y, r, e: 'ia', trazos: true }) }
    const o = x.blanco && p.unidades.find((y) => y.id === x.blanco), d = o && !o.caida && disco(p, o)
    if (d) ps.push({ t: 'linea', pts: [borde({ ...aqui, r }, d), borde(d, aqui)], e: 'ia', trazos: true, ancho: 0.07 }, { t: 'circulo', x: d.x, y: d.y, r: d.r + 0.24, e: 'ia' })
  }
  const o = meta && p.objetivos.find((x) => x.id === meta)
  if (o) ps.push({ t: 'circulo', x: o.x, y: o.y, r: 1.15, e: 'ia', trazos: true })
  return ps
}
/** Radio que queda siempre limpio alrededor de cada objetivo. */
export const CLARO = 0.95
/** Aparta los rótulos que taparían un objetivo o se montarían entre sí. */
export function despejar(ps: Primitiva[], objetivos: Punto[]): Primitiva[] {
  const puestos: { x: number; y: number; an: number }[] = []
  return ps.map((x) => {
    if (x.t !== 'texto') return x
    // Los números de heridas se quedan junto a su ficha: solo se apartan de los objetivos.
    if (x.e === 'vida') return objetivos.some((o) => Math.abs(o.x - x.x) < CLARO && Math.abs(o.y - x.y) < CLARO) ? { ...x, y: x.y < 1.5 ? x.y + 2.2 : x.y - 1.3 } : x
    const an = x.s.length * 0.2 + 0.25, choca = (a: number, b: number) => objetivos.some((o) => Math.abs(o.x - a) < CLARO + an && Math.abs(o.y - b) < CLARO + 0.45) || puestos.some((o) => Math.abs(o.x - a) < o.an + an && Math.abs(o.y - b) < 0.85)
    let { x: a, y: b } = x
    if (choca(a, b)) buscar: for (let k = 1; k <= 8; k++) for (const [i, j] of [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]]) { const q = { x: x.x + i * k * 0.55, y: x.y + j * k * 0.45 }; if (q.x > an && q.x < ANCHO - an && q.y > 0.5 && q.y < ALTO - 0.4 && !choca(q.x, q.y)) { a = q.x; b = q.y; break buscar } }
    puestos.push({ x: a, y: b, an })
    return { ...x, x: a, y: b }
  })
}
export const armasDistancia = (p: Partida, u: Unidad) => armasDe(p, u).filter((w) => w.tipo === 'distancia')
