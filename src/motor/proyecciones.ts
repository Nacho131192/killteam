/**
 * Vectores, áreas y plantillas del tablero, en pulgadas y sin saber nada de cómo se pintan.
 * El tablero 3D y el plano dibujan la misma lista de primitivas.
 */
import type { Arma } from '../tipos'
import { ALTO, ANCHO, costeRuta, distancia, distanciaPieza, primerCorte, separacion, type Disco, type Punto } from './geometria'
import { interpretarReglas } from './reglasArma'
import { agenteDe, alcanceMovimiento, armasDe, basicas, clases, costeTerreno, disco, movDe, otro, unidad, validarDestino, vivas, type Partida, type Unidad } from './partida'
import { visionDe, vetoBlanco } from './asalto'

export type Estilo = 'mov' | 'movmal' | 'alcance' | 'tiro' | 'bloqueo' | 'area' | 'rafaga' | 'llama' | 'control' | 'amenaza' | 'apoyo' | 'rastro' | 'regla' | 'granada'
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
  const u = unidad(p, p.activa!.unidad), r = agenteDe(p, u).peana / 50.8, pts = cursor && ruta.length ? [...ruta, cursor] : ruta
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
  if (!u?.pos || !basicas.find((b) => b.id === accion)?.mueve) return null
  const celda = 0.5, n = ANCHO / celda + 1, m = ALTO / celda + 1, r = agenteDe(p, u).peana / 50.8, max = alcanceMovimiento(p, accion)
  const enemigos = vivas(p, otro(u.lado)).map((e) => disco(p, e)).filter((x): x is Disco => !!x), otros = p.unidades.filter((x) => !x.caida && x.id !== u.id).map((x) => disco(p, x)).filter((x): x is Disco => !!x)
  const libre = accion === 'cargar' || accion === 'retroceder', coste = new Float32Array(n * m).fill(Infinity), datos = new Uint8Array(n * m)
  const muros = p.terreno.filter((z) => clases[z.tipo]?.tapa), bajos = p.terreno.filter((z) => clases[z.tipo] && !clases[z.tipo].tapa && z.tipo !== 'alambre')
  const pos = (i: number, j: number) => ({ x: i * celda, y: j * celda })
  const bloqueada = (q: Punto) => q.x < r || q.y < r || q.x > ANCHO - r || q.y > ALTO - r || muros.some((z) => distanciaPieza(q, z) < r * 0.9) || (!libre && enemigos.some((e) => separacion({ ...q, r }, e) <= 1))
  const dentroBajo = (q: Punto) => bajos.find((z) => distanciaPieza(q, z) === 0)
  const cola: [number, number][] = [], i0 = Math.round(u.pos.x / celda), j0 = Math.round(u.pos.y / celda)
  coste[j0 * n + i0] = distancia(pos(i0, j0), u.pos)
  cola.push([coste[j0 * n + i0], j0 * n + i0])
  const vecinos = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]]
  while (cola.length) {
    let k = 0
    for (let a = 1; a < cola.length; a++) if (cola[a][0] < cola[k][0]) k = a
    const [c, id] = cola.splice(k, 1)[0], i = id % n, j = (id / n) | 0
    if (c > coste[id] + 1e-6) continue
    const aqui = dentroBajo(pos(i, j))
    for (const [di, dj] of vecinos) {
      const a = i + di, b = j + dj
      if (a < 0 || b < 0 || a >= n || b >= m) continue
      const q = pos(a, b), z = dentroBajo(q)
      let nc = c + Math.hypot(di, dj) * celda
      // Subirse a terreno bajo cuesta trepar; al Correr no se puede.
      if (z && z !== aqui) { if (accion === 'correr') continue; nc += Math.max(2, Math.ceil(clases[z.tipo].alto)) }
      if (nc > max + 0.02 || nc >= coste[b * n + a] - 1e-6 || bloqueada(q)) continue
      coste[b * n + a] = nc
      cola.push([nc, b * n + a])
    }
  }
  for (let id = 0; id < coste.length; id++) {
    if (coste[id] === Infinity) continue
    const q = { ...pos(id % n, (id / n) | 0), r }, encima = enemigos.some((e) => separacion(q, e) <= 1), choca = otros.some((o) => distancia(q, o) < r + o.r)
    datos[id] = choca || (accion === 'retroceder' && encima) ? 0 : accion === 'cargar' ? (encima ? 2 : 1) : 1
  }
  return { n, m, celda, datos, e: 'mov', e2: 'area' }
}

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
export const armasDistancia = (p: Partida, u: Unidad) => armasDe(p, u).filter((w) => w.tipo === 'distancia')
