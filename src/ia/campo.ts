import type { Agente, Arma, Lado } from '../tipos'
import { dentro, distanciaPieza, esquinas, radioPeana, type Punto } from '../motor/geometria'
import { interpretarReglas, normal, type Reglas } from '../motor/reglasArma'
import { ajustarImpactar } from '../motor/dados'
import { conMejoras, conRegla, foco, mejorasDe, resistenciaDe, sirve, type Mejora } from '../motor/asalto'
import { cumplen } from '../motor/requisitos'
import { agenteDe, agotada, congelar, armasDe, clases, controlDe, disco, esLider, movDe, otro, paDe, peorImpactar, propuestaTactica, vivas, type Partida, type Unidad } from '../motor/partida'
import type { Ajuste } from './niveles'
import type { PerfilAtaque } from './expectativa'
import { PESOS, type Pesos } from './pesos'

/** Copia de trabajo de la mesa, precalculada para poder evaluar miles de casillas por segundo. */
export interface ArmaIA { w: Arma; r: Reglas; perfil: PerfilAtaque; alcance: number; radio: number; silenciosa: boolean; pesada: boolean; /** Mejoras que dependen de a quién se ataca */ segun: Mejora[]; memo: Map<string, PerfilAtaque>; en: 'disparar' | 'combatir'; peor: number; fijas: Mejora[] }
export interface FichaIA { u: Unidad; a: Agente; lider: boolean; id: string; lado: Lado; x: number; y: number; r: number; h: number; salv: number; crit: number; resiste: boolean; lpa: number; mov: number; valor: number; tiro: ArmaIA[]; mele: ArmaIA[]; lista: boolean; oculta: boolean; camuflada: boolean; /** Solo rinde de cerca: le conviene quedar a distancia de carga */ acecha: boolean; /** Reglas suyas que estropean el arma del contrario */ guarda: Mejora[] }
interface PiezaIA { e: Punto[]; x: number; y: number; radio: number; tapa: boolean; pesado: boolean; alta: boolean; z: Partida['terreno'][number] }
export interface Vista { d: number; visible: boolean; cubierto: boolean; ofuscado: boolean }
export interface Meta { x: number; y: number; i: number; id: string; peso: number; dueno: Lado | null }
export interface Campo { /** Lo que le importa */ w: Pesos; humos: Punto[]; p: Partida; yo: Lado; n: Ajuste; mias: FichaIA[]; suyas: FichaIA[]; piezas: PiezaIA[]; metas: Meta[]; azar: () => number; tactica: string; restan: number; /** 0 al empezar el punto, 1 cuando ya no queda nadie por activar */ avance: number; vistas: Map<string, Vista[]> }

const armaIA = (p: Partida, u: Unidad, w: Arma, en: 'disparar' | 'combatir', peor: number): ArmaIA => {
  // Solo se cuentan los efectos que valen siempre; los condicionales se deciden al apuntar de verdad.
  const todas = mejorasDe(p, u, en).filter((m) => sirve(m, w) && (!m.efecto.condicion || m.efecto.si)), segun = todas.filter((m) => m.efecto.si?.some((r) => DE_BLANCO.test(r))), extra = todas.filter((m) => !segun.includes(m) && cumplen(p, u, null, m.efecto.si, { papel: en === 'disparar' ? 'dispara' : 'combate' })), r = interpretarReglas([...w.reglas, ...extra.flatMap((m) => m.efecto.reglas ?? [])])
  const { ataques: n, dano } = conMejoras(w, extra)
  return { w, r, perfil: { n, imp: ajustarImpactar(w.impactar, peor), reglas: r, dano }, alcance: r.alcance ?? 60, radio: r.area ?? r.rafaga ?? 0, silenciosa: r.silenciosa, pesada: !!r.pesada, segun, memo: new Map(), en, peor, fijas: extra }
}
/** Condiciones que preguntan por el contrario o por lo que los separa. */
const DE_BLANCO = /rival-|(^|[|!])(d|lejano|ve|visto-por|blanco-[a-z]+|marca-rival|mejor-ficha|menos-lpa|menos-listos|tirado|cerca-orador|matriz-[a-z]+|no-me-ve|cubierto-de-blanco|primario|escaneado)(:|$|\|)/
/** Cómo rinde esa arma contra ese enemigo en concreto, con las marcas, fichas y distancias de ahora. */
export function contraEl(c: Campo, f: FichaIA, w: ArmaIA, o: FichaIA, d: number): PerfilAtaque {
  if (!w.segun.length && !o.guarda.length) return w.perfil
  const k = `${o.id}${d <= 2 ? 0 : d <= 3 ? 1 : d <= 6 ? 2 : d <= 8 ? 3 : 4}`, ya = w.memo.get(k)
  if (ya) return ya
  const papel = w.en === 'disparar' ? 'dispara' as const : 'combate' as const, on = w.segun.filter((m) => cumplen(c.p, f.u, o.u, m.efecto.si, { papel, d })), quita = o.guarda.filter((m) => m.efecto.en === (w.en === 'disparar' ? 'defender' : 'combatir') && cumplen(c.p, o.u, f.u, m.efecto.si, { papel: w.en === 'disparar' ? 'recibe' : 'contraataca', d })).map((m) => m.efecto.rival!)
  let q = w.perfil
  if (on.length || quita.length) {
    const xs = [...w.fijas, ...on], { ataques, dano } = conMejoras(w.w, xs), fuera = quita.flatMap((x) => x.quita ?? []).map(normal), mejor = on.reduce((s, m) => s + (m.efecto.impactar ?? 0), 0) - (quita.some((x) => x.impactar) ? 1 : 0)
    const reglas = interpretarReglas([...w.w.reglas, ...xs.flatMap((m) => m.efecto.reglas ?? [])].filter((r) => !fuera.some((z) => normal(r).startsWith(z))))
    reglas.penetracion = Math.max(0, reglas.penetracion - quita.reduce((s, x) => s + (x.perfora ?? 0), 0))
    q = { n: Math.max(1, ataques + quita.reduce((s, x) => s + (x.ataques ?? 0), 0)), imp: ajustarImpactar(w.w.impactar, w.peor - mejor), reglas, dano }
  }
  w.memo.set(k, q)
  return q
}
export function fichaIA(p: Partida, u: Unidad): FichaIA | null {
  const d = disco(p, u), a = agenteDe(p, u)
  if (!d) return null
  const peor = peorImpactar(p, u), ws = armasDe(p, u).filter((w) => { const l = interpretarReglas(w.reglas).limitada; return (!l || (u.usos[w.id] ?? 0) < l) && !agotada(p, u, w) })
  const tiro = ws.filter((w) => w.tipo === 'distancia' && foco(p, u, w) === undefined && !conRegla(w, 'indukzion')).map((w) => armaIA(p, u, w, 'disparar', peor)), mele = ws.filter((w) => w.tipo === 'cuerpo' && w.ataques > 0).map((w) => armaIA(p, u, w, 'combatir', peor))
  const poder = (xs: ArmaIA[]) => Math.max(0, ...xs.map((w) => (w.perfil.n * (7 - w.perfil.imp) * (w.w.dano[0] + w.w.dano[1])) / 12)), pt = poder(tiro.filter((w) => !/^granada/.test(normal(w.w.nombre)))), pm = poder(mele), fuerza = Math.max(pt, pm)
  const acecha = pm > pt * 1.6 || ws.some((w) => conRegla(w, 'explosiva') || (w.tipo === 'cuerpo' && conRegla(w, 'detonar')))
  const def = mejorasDe(p, u, 'defender').filter((m) => (!m.efecto.condicion || m.efecto.si) && cumplen(p, u, null, m.efecto.si?.filter((r) => !DE_BLANCO.test(r)), { papel: 'recibe' })), guarda = [...def, ...mejorasDe(p, u, 'combatir')].filter((m) => m.efecto.rival && !m.efecto.condicion)
  return { guarda, acecha, u, a, lider: esLider(p, u), id: u.id, lado: u.lado, x: d.x, y: d.y, r: d.r, h: u.heridas, salv: Math.max(2, Math.min(6, a.salv - def.reduce((s, m) => s + (m.efecto.si?.some((r) => DE_BLANCO.test(r)) ? 0 : (m.efecto.salvMas ?? 0)), 0))), crit: a.habilidades.some((h) => /^fortaleza repugnante/.test(normal(h.nombre))) ? 5 : 6, resiste: !!resistenciaDe(p, u) || def.some((m) => m.efecto.resiste || (m.efecto.aguante && m.efecto.cada)), lpa: paDe(p, u), mov: movDe(p, u), tiro, mele, lista: u.lista, oculta: u.orden === 'ocultar', camuflada: a.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre))), valor: 5 + a.heridas * 0.45 + a.lpa * 1.2 + fuerza * 0.5 + (a.lider ? 3 : 0) }
}
export function crearCampo(p: Partida, yo: Lado, n: Ajuste, azar: () => number): Campo {
  // Mientras se piensa la mesa no cambia: las reglas en vigor de cada uno se calculan una vez.
  if (p.fase !== 'despliegue') congelar(p)
  const f = (l: Lado) => vivas(p, l).map((u) => fichaIA(p, u)).filter((x): x is FichaIA => !!x)
  const piezas = p.terreno.filter((z) => clases[z.tipo] && clases[z.tipo].clase !== 'expuesto').map((z) => ({ z, e: esquinas(z), x: z.x, y: z.y, radio: Math.hypot(z.an, z.al) / 2, tapa: clases[z.tipo].tapa, pesado: clases[z.tipo].clase === 'pesado', alta: clases[z.tipo].aventajado }))
  const metas = p.objetivos.map((o, i) => ({ x: o.x, y: o.y, i, id: o.id, dueno: controlDe(p, o), peso: 1 }))
  // Cada operación crítica hace valer unos objetivos más que otros.
  if (p.critica === 'cierre') { const lejano = [...metas.slice(1)].sort((a, b) => (yo === 0 ? b.x - a.x : a.x - b.x))[0]; for (const m of metas) m.peso = m.i === 0 ? 1.5 : m === lejano ? 1.3 : 0.35 }
  const mias = f(yo), suyas = f(otro(yo)), todas = mias.length + suyas.length
  const c: Campo = { w: n.pesos ?? PESOS, humos: p.marcadores.filter((m) => m.tipo === 'humo'), p, yo, n, azar, mias, suyas, piezas, metas, tactica: p.bandos[yo].tactica, restan: 4 - p.punto, avance: p.fase === 'tiroteo' && todas ? 1 - [...mias, ...suyas].filter((x) => x.lista).length / todas : 0, vistas: new Map() }
  // Un enemigo vale más cuanto más daño puede hacer ahora mismo a los propios.
  if (n.foco) for (const e of suyas) {
    let pega = 0
    for (const m of mias) { const v = mirar(c, e.x, e.y, e.r, m.x, m.y, m.r); if (!v.visible || (m.oculta && v.cubierto)) { if (v.d > e.mov + 3) continue } for (const w of e.tiro) if (v.visible && v.d <= w.alcance) pega = Math.max(pega, (w.perfil.n * (7 - w.perfil.imp) * (w.w.dano[0] + w.w.dano[1])) / 12 / Math.max(4, m.h)); if (v.d <= e.mov + 3) for (const w of e.mele) pega = Math.max(pega, (w.perfil.n * (7 - w.perfil.imp) * (w.w.dano[0] + w.w.dano[1])) / 14 / Math.max(4, m.h)) }
    e.valor *= 1 + n.foco * 0.45 * Math.min(1.2, pega) * (e.lista ? 1 : c.restan ? 0.5 : 0)
  }
  return c
}

const corta = (ax: number, ay: number, bx: number, by: number, e: Punto[]) => {
  for (let i = 0; i < 4; i++) {
    const c = e[i], d = e[(i + 1) & 3], p = (bx - ax) * (c.y - ay) - (by - ay) * (c.x - ax), q = (bx - ax) * (d.y - ay) - (by - ay) * (d.x - ax)
    if (p * q >= 0) continue
    const r = (d.x - c.x) * (ay - c.y) - (d.y - c.y) * (ax - c.x), s = (d.x - c.x) * (by - c.y) - (d.y - c.y) * (bx - c.x)
    if (r * s < 0) return true
  }
  return false
}
/** Versión rápida de la línea de visión del motor: siete rayos en vez de noventa. pruebas/vision.test.ts vigila que coincidan. */
export function mirar(c: Campo, ax: number, ay: number, ar: number, bx: number, by: number, br: number): Vista {
  // El terreno no se mueve: lo que se ve entre dos puntos se calcula una vez por batalla. El humo se mira aparte.
  let m = vistas.get(c.p.terreno)
  if (!m || m.size > 60000) vistas.set(c.p.terreno, (m = new Map()))
  const k = `${ax},${ay},${ar},${bx},${by},${br}`
  let v = m.get(k)
  if (!v) m.set(k, (v = trazar(c, ax, ay, ar, bx, by, br)))
  if (c.humos.length && !v.ofuscado && !v.cubierto && v.d > 2) for (const h of c.humos) if (Math.hypot(ax - h.x, ay - h.y) + ar <= 1 || Math.hypot(bx - h.x, by - h.y) + br <= 1) return { ...v, ofuscado: true }
  return v
}
const vistas = new WeakMap<Partida['terreno'], Map<string, Vista>>()
function trazar(c: Campo, ax: number, ay: number, ar: number, bx: number, by: number, br: number): Vista {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, d = Math.max(0, l - ar - br), px = (-dy / l) * br * 0.95, py = (dx / l) * br * 0.95, qx = (-dy / l) * ar * 0.95, qy = (dx / l) * ar * 0.95
  // Punto de la peana que mira al tirador: lo que quede detrás no cubre.
  const fx = bx - (dx / l) * br * 0.96, fy = by - (dy / l) * br * 0.96
  let tapados = 0, cubierto = false, ofuscado = false
  // Quien está sobre una plataforma se cubre con su borde, pero solo frente a quien dispara desde abajo.
  const pisoA = c.piezas.find((z) => z.alta && dentro({ x: ax, y: ay }, z.z)), pisoB = c.piezas.find((z) => z.alta && dentro({ x: bx, y: by }, z.z))
  if (pisoB && !pisoA && d > 2) cubierto = true
  for (const z of c.piezas) {
    if (z === pisoA || z === pisoB) continue
    // Descarte rápido: la pieza queda lejos de la línea.
    const t = Math.max(0, Math.min(1, ((z.x - ax) * dx + (z.y - ay) * dy) / (l * l)))
    if (Math.hypot(ax + dx * t - z.x, ay + dy * t - z.y) > z.radio + Math.max(ar, br)) continue
    const sobre = dentro({ x: bx, y: by }, z.z) || dentro({ x: ax, y: ay }, z.z), k0 = corta(ax, ay, bx, by, z.e), kf = sobre || corta(ax, ay, fx, fy, z.e), k1 = corta(ax, ay, bx + px, by + py, z.e), k2 = corta(ax, ay, bx - px, by - py, z.e)
    // La cobertura mira todo el pasillo entre las dos peanas, no solo los rayos que salen del centro.
    if (z.tapa) tapados |= +k0 | (+k1 << 1) | (+k2 << 2)
    if (!kf && !k1 && !k2 && !corta(ax + qx, ay + qy, bx + px, by + py, z.e) && !corta(ax - qx, ay - qy, bx - px, by - py, z.e) && !corta(ax + qx, ay + qy, bx - px, by - py, z.e) && !corta(ax - qx, ay - qy, bx + px, by + py, z.e)) continue
    const cerca = distanciaPieza({ x: bx, y: by }, z.z) - br
    if (cerca <= 1 && d > 2) cubierto = true
    else if (z.pesado && cerca > 1 && distanciaPieza({ x: ax, y: ay }, z.z) - ar > 1) ofuscado = true
  }
  return { d, visible: tapados !== 7, cubierto, ofuscado: ofuscado && !cubierto }
}
export const radioDe = (a: Agente) => radioPeana(a.peana)
/** Puntos tácticos que daría una colocación, según la operación propia. */
export const notaTactica = (c: Campo) => propuestaTactica(c.p, c.yo) ?? 0
