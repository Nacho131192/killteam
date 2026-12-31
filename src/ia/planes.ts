import type { Orden } from '../tipos'
import { distancia, enTerritorio, type Punto } from '../motor/geometria'
import { armasLucha, conRegla, loVe, vetoArma } from '../motor/asalto'
import { interpretarReglas, normal } from '../motor/reglasArma'
import { GUIADAS } from '../motor/unicas'
import { alcanceDe, basicas, costeTerreno, doblesDe, otro, segundoDisparo, umbralesBajas, armasDe, peorImpactar, type Partida } from '../motor/partida'
import { alcanzable, rutaHasta, type Alcanzable } from '../motor/proyecciones'
import { costeRuta } from '../motor/geometria'
import { alMenos, esperar, esperarLucha, util, type Golpe } from './expectativa'
import { crearCampo, mirar, type ArmaIA, type Campo, type FichaIA } from './campo'
import { NIVELES } from './niveles'

export type AccionMover = 'reposicionarse' | 'correr' | 'retroceder' | 'cargar'
export type PasoPlan = { t: 'mover'; accion: AccionMover; ruta: Punto[]; coste: number } | { t: 'disparar'; arma: string; blanco: string } | { t: 'combatir'; blanco: string; /** Arma concreta, si no es la mejor de siempre */ arma?: string } | { t: 'indukzion'; arma: string; pos: Punto } | { t: 'estallar'; arma: string } | { t: 'mision' } | { t: 'unica'; nombre: string; objetivo: string | null }
export interface Motivo { tipo: 'atacar' | 'cargar' | 'objetivo' | 'mision' | 'avanzar' | 'cubrirse' | 'apoyar' | 'aguantar'; texto: string; meta?: string; blanco?: string }
export interface Plan { unidad: string; orden: Orden; pasos: PasoPlan[]; valor: number; ganancia: number; destino: Punto; motivo: Motivo }

/* ───────── valoración ───────── */
/** Lo que vale quitar esas heridas: más si incapacita, si evita una activación o si sube el grado de bajas. */
export function valorDano(c: Campo, g: Golpe, o: FichaIA): number {
  const m = util(g, o.h) / o.h, k = alMenos(g, o.h), inicial = c.p.bandos[o.lado].inicial, caidos = inicial - (o.lado === c.yo ? c.mias : c.suyas).length, sube = umbralesBajas(inicial).includes(caidos + 1) ? 7 : 2
  const jefe = c.tactica === 'cabeza' && o.lider && o.lado !== c.yo ? 8 : 0
  return o.valor * (0.5 * m + 0.6 * k) + k * (sube + jefe + (o.lista ? 3 : 0))
}
export interface Tiro { arma: ArmaIA; blanco: FichaIA; valor: number; k: number }
/** Mejor disparo desde un punto, con sus riesgos: fuego amigo, sobrecalentamiento y armas de pocos usos. */
export function mejorTiro(c: Campo, f: FichaIA, x: number, y: number, movido: boolean, orden: Orden, vale: (w: ArmaIA) => boolean = () => true): Tiro | null {
  let mejor: Tiro | null = null
  for (const o of c.suyas) {
    // No se dispara a quien tiene encima a un amigo.
    if (c.mias.some((m) => m.id !== f.id && Math.hypot(m.x - o.x, m.y - o.y) - m.r - o.r <= 1)) continue
    let v: ReturnType<typeof mirar> | null = null
    for (const w of f.tiro) {
      if ((orden === 'ocultar' && !w.silenciosa) || (w.pesada && movido) || !vale(w)) continue
      v ??= mirar(c, x, y, f.r, o.x, o.y, o.r)
      if (!v.visible || v.d > w.alcance || (o.oculta && v.cubierto && w.r.buscadora !== 'todo')) continue
      const g = esperar(w.perfil, { salv: o.salv, crit: o.crit, cubierto: v.cubierto, ofuscado: v.ofuscado, resiste: o.resiste })
      let valor = valorDano(c, g, o)
      if (w.radio) for (const q of [...c.suyas, ...(w.r.area ? c.mias : [])]) if (q.id !== o.id && q.id !== f.id && Math.hypot(q.x - o.x, q.y - o.y) - q.r - o.r <= w.radio) valor += valorDano(c, esperar(w.perfil, { salv: q.salv, crit: q.crit, cubierto: v.cubierto, ofuscado: v.ofuscado, resiste: q.resiste }), q) * (q.lado === c.yo ? -1.3 : 0.9)
      if (w.r.sobrecalentamiento) { let dano = 0, cae = 0; for (let t = 1; t < w.perfil.imp; t++) { dano += t / 3; if (t * 2 >= f.h) cae += 1 / 6 } valor -= f.valor * (0.5 * Math.min(1, dano / f.h) + 0.7 * cae) }
      if (w.r.limitada || /^granada/.test(normal(w.w.nombre))) valor -= 1.2
      if (!mejor || valor > mejor.valor) mejor = { arma: w, blanco: o, valor, k: alMenos(g, o.h) }
    }
  }
  return mejor && mejor.valor > 0.25 ? mejor : null
}
/** Peligro de acabar ahí: fuego directo, quien pueda buscar ángulo y quien pueda cargar. */
export function amenaza(c: Campo, f: FichaIA, x: number, y: number, orden: Orden): number {
  let total = 0
  // La visión de cada rival sobre una casilla no depende de la orden: se calcula una vez.
  const clave = `${f.id}|${x}|${y}`
  let vs = c.vistas.get(clave)
  if (!vs) c.vistas.set(clave, (vs = c.suyas.map((e) => mirar(c, e.x, e.y, e.r, x, y, f.r))))
  for (let i = 0; i < c.suyas.length; i++) {
    const e = c.suyas[i], turno = e.lista ? 1 : c.restan > 0 ? 0.45 : 0
    if (!turno) continue
    const v = vs[i], valido = v.visible && !(orden === 'ocultar' && v.cubierto)
    let peor = 0
    for (const w of e.tiro) {
      const llega = v.d <= w.alcance, alMover = v.d <= w.alcance + e.mov
      if (!llega && !alMover) continue
      const g = esperar(w.perfil, { salv: f.salv, crit: f.crit, cubierto: v.cubierto, ofuscado: v.ofuscado, resiste: f.resiste }), m = f.valor * (0.5 * (util(g, f.h) / f.h) + 0.6 * alMenos(g, f.h))
      // Fuera de vista el rival aún puede moverse y buscar ángulo; oculto tras cobertura es mucho más difícil.
      peor = Math.max(peor, m * (valido && llega ? 1 : orden === 'ocultar' ? 0.14 : v.cubierto || !v.visible ? 0.3 : 0.45))
    }
    if (v.d <= e.mov + 3) for (const w of e.mele) { const d = (w.perfil.n * (7 - w.perfil.imp) * (w.w.dano[0] + w.w.dano[1])) / 12; peor = Math.max(peor, f.valor * 0.45 * Math.min(1, d / f.h) * (v.d <= 1 ? 1 : 0.7)) }
    total += peor * turno
  }
  // Varias amenazas se acumulan cada vez menos: nadie cae dos veces.
  return f.valor * 1.15 * (1 - Math.exp(-total / (f.valor * 1.15)))
}
const disputa = (f: { r: number }, x: number, y: number, m: { x: number; y: number }) => Math.hypot(x - m.x, y - m.y) - f.r - 0.79 <= 1
/** Valor de misión de una posición: controlar, disputar, acercarse y operación táctica propia. */
export function mision(c: Campo, f: FichaIA, x: number, y: number): { valor: number; meta: string | null } {
  // Los objetivos se cuentan al acabar el punto: pesan más cuanto menos queda por activar.
  const urge = (c.p.punto >= 4 ? 1.35 : c.p.punto === 1 ? 0.8 : 1) * (c.n.tempo ? 0.85 + 1.25 * c.avance * c.avance : 1)
  let valor = 0, tira = 0, meta: string | null = null
  for (const m of c.metas) {
    const w = 6.5 * m.peso * urge, otros = (xs: FichaIA[]) => xs.reduce((s, q) => s + (q.id !== f.id && disputa(q, q.x, q.y, m) ? q.lpa : 0), 0), mios = otros(c.mias), suyos = otros(c.suyas), aqui = disputa(f, x, y, m), nuevo = mios + (aqui ? f.lpa : 0)
    if (nuevo > suyos) valor += w * (aqui && mios > suyos ? 1.08 : 1)
    else if (nuevo === suyos && suyos > 0) valor += w * 0.45
    if (aqui && nuevo > suyos && c.p.critica === 'ceniza' && c.p.objetivos[m.i].marca !== c.yo) valor += 1.5
    if (mios <= suyos) {
      const d = Math.max(0, Math.hypot(x - m.x, y - m.y) - f.r - 1.7), delante = c.mias.filter((q) => q.id !== f.id && Math.hypot(q.x - m.x, q.y - m.y) < d).length, t = (w * 0.75 * Math.exp(-d / 6.5)) / (1 + 0.55 * delante)
      if (t > tira) { tira = t; meta = m.id }
    } else if (aqui) meta ??= m.id
  }
  valor += tira
  const d = { x, y, r: f.r }, solo = !c.suyas.some((e) => Math.hypot(e.x - x, e.y - y) - e.r - f.r <= 1), alli = enTerritorio(d, otro(c.yo)) && solo
  if (c.tactica === 'cuna' && alli) valor += Math.max(0.6, 5 - 2.2 * c.mias.filter((q) => q.id !== f.id && enTerritorio(q, otro(c.yo))).length)
  if (c.tactica === 'ojos' && alli) valor += c.mias.some((q) => q.id !== f.id && enTerritorio(q, otro(c.yo)) && q.y < 11 === y < 11) ? 0.5 : 4.5
  if (c.tactica === 'muralla' && enTerritorio(d, c.yo)) { const propio = [...c.metas].sort((a, b) => (c.yo === 0 ? a.x - b.x : b.x - a.x))[0]; if (propio && disputa(f, x, y, propio)) valor += 2.5 }
  return { valor, meta }
}
/** Lo que vale quedar a distancia de carga para quien solo rinde de cerca. */
const ACECHO = 2.2
/** Nota de terminar ahí con esa orden. */
export function posicion(c: Campo, f: FichaIA, x: number, y: number, orden: Orden, seguro = 0) {
  const n = c.n, m = mision(c, f, x, y), a = n.miedo ? amenaza(c, f, x, y, orden) * (1 - seguro) : 0
  const juntos = c.suyas.some((e) => e.tiro.some((w) => w.radio)) ? c.mias.filter((q) => q.id !== f.id && Math.hypot(q.x - x, q.y - y) - q.r - f.r < 2).length * 0.5 : 0
  // Quien solo pega de cerca gana quedándose a tiro de carga.
  const acecho = f.acecha && c.suyas.length ? ACECHO * n.agresion * Math.exp(-Math.max(0, Math.min(...c.suyas.map((e) => Math.hypot(e.x - x, e.y - y) - e.r - f.r)) - f.mov - 2) / 4) : 0
  return { valor: m.valor * n.mision + acecho - a * n.miedo - juntos * n.miedo + (orden === 'trabar' ? 0.3 : 0), meta: m.meta, peligro: a }
}

/** Lo que vale detonar contra ese enemigo con un éxito crítico (2D6+6) o normal (1D6+6), contando a todos los que alcanza. */
export function valorDetonar(c: Campo, f: FichaIA, e: FichaIA, w: { ataques: number; impactar: number; reglas: string[] }): { valor: number; critico: number; normal: number } {
  const DOS = [1, 1, 35 / 36, 33 / 36, 30 / 36, 26 / 36, 21 / 36, 15 / 36, 10 / 36, 6 / 36, 3 / 36, 1 / 36]
  // Probabilidad de llegar a h con cada tirada.
  const cae = (h: number, crit: boolean) => { const n = h - 6; return n <= 1 ? 1 : crit ? (n > 12 ? 0 : DOS[n - 1]) : Math.max(0, (7 - n) / 6) }
  const dano = (q: FichaIA, crit: boolean, mio: boolean) => { const k = cae(q.h, crit), inicial = c.p.bandos[q.lado].inicial, sube = umbralesBajas(inicial).includes(inicial - (q.lado === c.yo ? c.mias : c.suyas).length + 1) ? 7 : 2; return q.valor * (0.5 * Math.min(1, (crit ? 13 : 9.5) / q.h) + 0.6 * k) * (mio ? 0.45 + 0.55 * (q.h / q.a.heridas) : 1) + k * (mio ? 1.5 : sube + (q.lista ? 3 : 0) + 0.8) }
  const junto = (q: FichaIA) => q.id !== e.id && q.id !== f.id && Math.hypot(q.x - e.x, q.y - e.y) - q.r - e.r <= 1
  const total = (crit: boolean) => dano(e, crit, false) + c.suyas.filter(junto).reduce((s, q) => s + dano(q, crit, false), 0) - [f, ...c.mias.filter(junto)].reduce((s, q) => s + dano(q, crit, true), 0) + 0.8
  const critico = total(true), normal = total(false), r = interpretarReglas(w.reglas), pc = (7 - (r.letal ?? 6)) / 6, pn = Math.max(0, (7 - w.impactar) / 6 - pc), hay = (x: number) => 1 - (1 - x) ** w.ataques
  // Con los dos tipos de éxito a mano se queda con el que más convenga.
  const mejor = critico >= normal ? hay(pc) * critico + (1 - hay(pc)) * hay(pn / (1 - pc)) * normal : hay(pn) * normal + (1 - hay(pn)) * hay(pc / (1 - pn)) * critico
  return { valor: mejor, critico, normal }
}

/* ───────── generación de planes ───────── */
const con = (c: Campo, f: FichaIA, x: number, y: number): Campo => ({ ...c, vistas: new Map(), p: { ...c.p, unidades: c.p.unidades.map((u) => (u.id === f.id ? { ...u, pos: { x, y } } : u)) }, mias: c.mias.map((q) => (q.id === f.id ? { ...q, x, y } : q)) })
/** Segundo disparo: solo si una regla lo permite y con las armas que esa regla admite. */
function segundo(c: Campo, f: FichaIA, movido: boolean, uno: ArmaIA): ((w: ArmaIA) => boolean) | null {
  // El motor dice qué parejas de armas valen; las que cuestan PA de más no entran en los planes.
  const u = c.p.unidades.find((x) => x.id === f.id)!, vale = (w: ArmaIA) => { const s = segundoDisparo(c.p, u, uno.w, w.w, movido); return !s.motivo && !s.pa }
  return doblesDe(c.p, u).some((d) => d.disparar) ? vale : null
}
/** Contraataque de quien no lleva armas de combate. */
const NADA = { n: 0, imp: 6, reglas: interpretarReglas([]), dano: [0, 0] as [number, number] }
interface Borrador { orden: Orden; valor: number; x: number; y: number; hacer: () => PasoPlan[] | null; motivo: Motivo }
const nombreMeta = (c: Campo, id: string | null) => `el objetivo ${(c.metas.find((m) => m.id === id)?.i ?? 0) + 1}`

/** Todos los planes razonables de un agente, del mejor al peor. `pa` son los puntos que le quedan. */
export function planear(c: Campo, f: FichaIA, pa: number, hechas: string[], movidoYa: number, ordenFija: Orden | null, reaccion = false): Plan[] {
  const { p } = c, u = f.u, bs: Borrador[] = [], encima = c.suyas.filter((e) => Math.hypot(e.x - f.x, e.y - f.y) - e.r - f.r <= 1), hizo = (x: string) => hechas.includes(x), ordenes: Orden[] = ordenFija ? [ordenFija] : ['trabar', 'ocultar']
  const dobles = doblesDe(p, u), doble = dobles.some((d) => d.combatir), dispara2 = dobles.some((d) => d.disparar && !(d.disparar.sinMover && movidoYa > 0)), azar = (v: number) => v * (1 + (c.azar() - 0.5) * 2 * c.n.ruido) + (c.azar() - 0.5) * 7 * c.n.ruido
  const base = posicion(c, f, f.x, f.y, u.orden).valor
  const ruta = (accion: AccionMover, a: Alcanzable, id: number, de: Campo = c, fq = f): PasoPlan | null => { const q = de.p.unidades.find((z) => z.id === fq.id)!, r = rutaHasta(de.p, q, accion, a, id); return r ? { t: 'mover', accion, ruta: r, coste: costeRuta(r) + costeTerreno(de.p, q, r).extra } : null }
  const lucha = (e: FichaIA, veces: number) => {
    const mia = f.mele.reduce<ArmaIA | null>((m, w) => (!m || w.perfil.n * (7 - w.perfil.imp) * (w.w.dano[0] + w.w.dano[1]) > m.perfil.n * (7 - m.perfil.imp) * (m.w.dano[0] + m.w.dano[1]) ? w : m), null), suya = e.mele[0]?.perfil ?? NADA
    if (!mia) return null
    const r = esperarLucha(mia.perfil, suya, f.h, e.h, f.resiste, e.resiste), inicial = p.bandos[e.lado].inicial, sube = umbralesBajas(inicial).includes(inicial - c.suyas.length + 1) ? 7 : 2, mato = veces > 1 ? 1 - (1 - r.mato) ** 1.7 : r.mato, hago = Math.min(e.h, r.hago * (veces > 1 ? 1.6 : 1)), recibo = Math.min(f.h, r.recibo * (veces > 1 ? 1.45 : 1)), caigo = veces > 1 ? Math.min(1, r.caigo * 1.6) : r.caigo
    return { mato, valor: c.n.agresion * (e.valor * (0.5 * (hago / e.h) + 0.6 * mato) + mato * (sube + (e.lista ? 3 : 0) + (c.tactica === 'cabeza' && e.lider ? 8 : 0))) - f.valor * (0.5 * (recibo / f.h) + 0.7 * caigo) * (0.4 + 0.6 * c.n.miedo) }
  }
  /* ── detonar: daña a todos los que rodean al enemigo, amigos y quien la lleva incluidos ── */
  const detona = (e: FichaIA, x: number, y: number) => { const w = armasLucha(p, u).find((q) => conRegla(q, 'detonar') && !u.usos[q.id]), v = w && valorDetonar(c, { ...f, x, y }, e, w); return w && v ? { arma: w.id, valor: v.valor } : null }
  /* ── estallar: el arma no apunta a nadie, alcanza a todos los que tenga cerca ── */
  const bomba = pa >= 1 && !hizo('disparar') && ordenes.includes('trabar') ? armasDe(p, u).find((w) => conRegla(w, 'explosiva') && !vetoArma(p, { ...u, orden: 'trabar' }, w)) : undefined
  const estalla = (x: number, y: number) => {
    if (!bomba) return -1
    const r = interpretarReglas(bomba.reglas), perfil = { n: bomba.ataques, imp: Math.min(6, bomba.impactar + peorImpactar(p, u)), reglas: r, dano: bomba.dano }, golpe = (q: FichaIA) => esperar(perfil, { salv: q.salv, crit: q.crit, cubierto: false, ofuscado: false, resiste: q.resiste }), cerca = (q: FichaIA) => q.id !== f.id && Math.hypot(q.x - x, q.y - y) - q.r - f.r <= (r.area ?? 1)
    const k = alMenos(golpe(f), f.h), suyos = c.suyas.filter(cerca).reduce((s, q) => s + valorDano(c, golpe(q), q), 0)
    return suyos ? suyos - c.mias.filter(cerca).reduce((s, q) => s + valorDano(c, golpe(q), q) * 1.3, 0) - k * f.valor * 0.45 : -1
  }
  const explota: PasoPlan = { t: 'estallar', arma: bomba?.id ?? '' }, porque: Motivo = { tipo: 'atacar', texto: 'Hace estallar sus explosivos en medio del enemigo' }
  if (bomba) {
    const aqui = estalla(f.x, f.y)
    if (aqui > 0) bs.push({ orden: 'trabar', x: f.x, y: f.y, valor: aqui, hacer: () => [explota], motivo: porque })
    // Lo suyo es acercarse y estallar en la misma activación.
    if (pa >= 2 && !encima.length && !reaccion && !hizo('reposicionarse') && !hizo('cargar') && !hizo('correr')) for (const accion of ['cargar', 'reposicionarse'] as const) {
      const a = alcanzable(p, u, accion, alcanceDe(p, u, accion))
      let top: { id: number; x: number; y: number; v: number } | null = null
      if (a) for (let id = 0; id < a.mascara.datos.length; id++) { if (!a.mascara.datos[id] || (accion === 'cargar' && a.mascara.datos[id] !== 2)) continue; const x = (id % a.mascara.n) * a.mascara.celda, y = ((id / a.mascara.n) | 0) * a.mascara.celda; if (!c.suyas.some((q) => Math.hypot(q.x - x, q.y - y) - q.r - f.r <= 1.6)) continue; const v = estalla(x, y); if (v > 0 && (!top || v > top.v)) top = { id, x, y, v } }
      if (a && top) { const t = top; bs.push({ orden: 'trabar', x: t.x, y: t.y, valor: t.v + 0.2, hacer: () => { const m = ruta(accion, a, t.id); return m && [m, explota] }, motivo: porque }) }
    }
  }
  /* ── con un enemigo encima ── */
  if (encima.length) {
    if (pa >= 1 && (!hizo('combatir') || (doble && hechas.filter((x) => x === 'combatir').length < 2))) for (const e of encima) for (const veces of pa >= 2 && doble && !hizo('combatir') ? [2, 1] : [1]) {
      const l = lucha(e, veces)
      if (l) for (const orden of ordenes) bs.push({ orden, x: f.x, y: f.y, valor: l.valor + posicion(c, f, f.x, f.y, orden, 1 - l.mato).valor, hacer: () => Array.from({ length: veces }, () => ({ t: 'combatir', blanco: e.id }) as PasoPlan), motivo: { tipo: 'atacar', blanco: e.id, texto: `Remata a ${e.u.nombre} cuerpo a cuerpo` } })
    }
    if (pa >= 1 && !hizo('combatir')) for (const e of encima) { const d = detona(e, f.x, f.y); if (d) for (const orden of ordenes) bs.push({ orden, x: f.x, y: f.y, valor: d.valor, hacer: () => [{ t: 'combatir', blanco: e.id, arma: d.arma }], motivo: { tipo: 'atacar', blanco: e.id, texto: `Detona junto a ${e.u.nombre}` } }) }
    if (pa >= 2 && !reaccion && !hizo('reposicionarse') && !hizo('cargar') && !hizo('retroceder')) {
      const a = alcanzable(p, u, 'retroceder', alcanceDe(p, u, 'retroceder'))
      if (a) for (const [id, x, y] of casillas(c, f, a, 1)) for (const orden of ordenes) { const q = posicion(c, f, x, y, orden), t = pa >= 3 ? mejorTiro(c, f, x, y, true, orden) : null; bs.push({ orden, x, y, valor: q.valor - 0.8 + (t ? t.valor * c.n.agresion : 0), hacer: () => { const m = ruta('retroceder', a, id); return m && [m, ...(t ? [{ t: 'disparar', arma: t.arma.w.id, blanco: t.blanco.id } as PasoPlan] : [])] }, motivo: { tipo: 'cubrirse', texto: `Se separa de ${encima[0].u.nombre}` } }) }
    }
  } else {
    const tirable = (n: number) => pa >= n && (!hizo('disparar') || (dispara2 && hechas.filter((x) => x === 'disparar').length < 2)), puedeMover = !hizo('reposicionarse') && !hizo('cargar') && !hizo('retroceder'), a = pa >= 1 && puedeMover ? alcanzable(p, u, 'reposicionarse', alcanceDe(p, u, 'reposicionarse', reaccion)) : null, sitios = a ? casillas(c, f, a, 1) : []
    const paso = (t: Tiro): PasoPlan => ({ t: 'disparar', arma: t.arma.w.id, blanco: t.blanco.id }), marca = (x: number, y: number) => p.critica === 'ceniza' && p.punto >= 1 && c.metas.some((m) => disputa(f, x, y, m) && p.objetivos[m.i].marca !== c.yo && m.dueno !== otro(c.yo))
    const contar = (t: Tiro, q: { peligro: number }): Motivo => ({ tipo: 'atacar', blanco: t.blanco.id, texto: `${t.k > 0.45 ? 'Busca eliminar' : 'Dispara'} a ${t.blanco.u.nombre}${q.peligro < 1 ? ' desde un sitio seguro' : ''}` })
    for (const orden of ordenes) {
      /* disparar sin moverse, y aprovechar lo que sobre */
      const t0 = tirable(1) ? mejorTiro(c, f, f.x, f.y, movidoYa > 0, orden) : null
      if (t0) {
        const otra = pa >= 2 && !reaccion && !hizo('disparar') ? segundo(c, f, movidoYa > 0, t0.arma) : null, t1 = otra ? mejorTiro(c, f, f.x, f.y, movidoYa > 0, orden, otra) : null, q = posicion(c, f, f.x, f.y, orden)
        bs.push({ orden, x: f.x, y: f.y, valor: t0.valor * c.n.agresion + q.valor, hacer: () => [paso(t0)], motivo: contar(t0, q) })
        if (t1) bs.push({ orden, x: f.x, y: f.y, valor: (t0.valor + t1.valor * (t1.blanco.id === t0.blanco.id ? 1 - t0.k * 0.8 : 0.95)) * c.n.agresion + q.valor, hacer: () => [paso(t0), paso(t1)], motivo: contar(t0, q) })
        if (pa >= 2 && a && !t0.arma.pesada) for (const [id, x, y] of sitios) { const z = posicion(c, f, x, y, orden); bs.push({ orden, x, y, valor: t0.valor * c.n.agresion + z.valor + 0.05, hacer: () => { const m = ruta('reposicionarse', a, id); return m && [paso(t0), m] }, motivo: { ...contar(t0, z), texto: `Dispara a ${t0.blanco.u.nombre} y se recoloca` } }) }
      }
      /* moverse y después lo que convenga */
      if (a) for (const [id, x, y] of sitios) {
        const q = posicion(c, f, x, y, orden), t = tirable(2) ? mejorTiro(c, f, x, y, true, orden) : null, m = pa >= 2 && marca(x, y) ? 5 * c.n.mision : 0, otra = t && pa >= 3 && !hizo('disparar') ? segundo(c, f, true, t.arma) : null, t2 = otra ? mejorTiro(c, f, x, y, true, orden, otra) : null
        const lleva = q.meta && Math.hypot(x - f.x, y - f.y) > 0.6, meta = c.metas.find((k) => k.id === q.meta), llega = meta && disputa(f, x, y, meta)
        const motivo: Motivo = t ? contar(t, q) : m ? { tipo: 'mision', meta: q.meta ?? undefined, texto: `Marca ${nombreMeta(c, q.meta)}` } : llega ? { tipo: 'objetivo', meta: q.meta!, texto: `Toma ${nombreMeta(c, q.meta)}` } : lleva && q.peligro < 2.5 ? { tipo: 'avanzar', meta: q.meta!, texto: `Avanza a cubierto hacia ${nombreMeta(c, q.meta)}` } : lleva ? { tipo: 'avanzar', meta: q.meta!, texto: `Avanza hacia ${nombreMeta(c, q.meta)}` } : { tipo: 'cubrirse', texto: 'Busca una posición más segura' }
        const mueve = () => ruta('reposicionarse', a, id)
        if (t && t.valor * c.n.agresion > m) bs.push({ orden, x, y, valor: q.valor + (t.valor + (t2 ? t2.valor * (t2.blanco.id === t.blanco.id ? 1 - t.k * 0.8 : 0.95) : 0)) * c.n.agresion + (!t2 && m && pa >= 3 ? m : 0), hacer: () => { const k = mueve(); return k && [k, paso(t), ...(t2 ? [paso(t2)] : m && pa >= 3 ? [{ t: 'mision' } as PasoPlan] : [])] }, motivo })
        else bs.push({ orden, x, y, valor: q.valor + m, hacer: () => { const k = mueve(); return k && [k, ...(m ? [{ t: 'mision' } as PasoPlan] : [])] }, motivo })
      }
      if (pa >= 1 && !hizo('mision') && marca(f.x, f.y)) bs.push({ orden, x: f.x, y: f.y, valor: posicion(c, f, f.x, f.y, orden).valor + 5 * c.n.mision, hacer: () => [{ t: 'mision' }], motivo: { tipo: 'mision', texto: 'Marca el objetivo que pisa' } })
      bs.push({ orden, x: f.x, y: f.y, valor: posicion(c, f, f.x, f.y, orden).valor, hacer: () => [], motivo: { tipo: 'aguantar', texto: orden === 'ocultar' ? 'Aguanta oculto en su sitio' : 'Mantiene la posición y vigila' } })
    }
    /* cargar y combatir */
    if (pa >= 2 && puedeMover && !hizo('correr') && ordenes.includes('trabar') && f.mele.length && !reaccion) {
      const k = alcanzable(p, u, 'cargar', alcanceDe(p, u, 'cargar'))
      if (k) for (const e of c.suyas) {
        let mejor = -1, d = Infinity
        for (let id = 0; id < k.coste.length; id++) if (k.mascara.datos[id] === 2) { const x = (id % k.mascara.n) * k.mascara.celda, y = ((id / k.mascara.n) | 0) * k.mascara.celda, s = Math.hypot(e.x - x, e.y - y) - e.r - f.r, cuantos = c.suyas.filter((o) => Math.hypot(o.x - x, o.y - y) - o.r - f.r <= 1).length; if (s <= 1 && k.coste[id] + cuantos * 3 < d) { d = k.coste[id] + cuantos * 3; mejor = id } }
        if (mejor < 0) continue
        const x = (mejor % k.mascara.n) * k.mascara.celda, y = ((mejor / k.mascara.n) | 0) * k.mascara.celda, l = lucha(e, pa >= 3 && doble ? 2 : 1), veces = pa >= 3 && doble ? 2 : 1
        if (l) bs.push({ orden: 'trabar', x, y, valor: l.valor + posicion(c, f, x, y, 'trabar', 1 - l.mato).valor, hacer: () => { const m = ruta('cargar', k, mejor); return m && [m, ...Array.from({ length: veces }, () => ({ t: 'combatir', blanco: e.id }) as PasoPlan)] }, motivo: { tipo: 'cargar', blanco: e.id, texto: `Carga contra ${e.u.nombre}` } })
        const b = detona(e, x, y)
        if (b) bs.push({ orden: 'trabar', x, y, valor: b.valor, hacer: () => { const m = ruta('cargar', k, mejor); return m && [m, { t: 'combatir', blanco: e.id, arma: b.arma }] }, motivo: { tipo: 'cargar', blanco: e.id, texto: `Carga contra ${e.u.nombre} para detonar` } })
      }
    }
  }
  /* ── induktor: un marcador que hiere y estorba a todos los que tenga cerca ── */
  const ind = !encima.length && pa >= 1 && !hizo('disparar') && ordenes.includes('trabar') ? armasDe(p, u).find((w) => conRegla(w, 'indukzion') && !vetoArma(p, { ...u, orden: 'trabar' }, w)) : undefined
  if (ind) {
    const exitos = (ind.ataques * Math.max(0, 7 - Math.min(6, ind.impactar + peorImpactar(p, u)))) / 6, radio = 1 + Math.min(3, exitos), sitios = c.suyas.flatMap((e, i) => [{ x: e.x, y: e.y }, ...c.suyas.slice(i + 1).filter((o) => Math.hypot(o.x - e.x, o.y - e.y) <= radio * 2.2).map((o) => ({ x: (e.x + o.x) / 2, y: (e.y + o.y) / 2 }))])
    const pesa = (q: FichaIA, s: Punto) => (Math.hypot(q.x - s.x, q.y - s.y) - q.r <= radio ? q.valor * 0.5 * (Math.min(2, q.h) / q.h) + (q.h <= 2 ? 4 : 0) + 1.1 + (q.lista ? 0.6 : 0) : 0)
    const notas = sitios.map((s) => ({ s, v: c.suyas.reduce((n, q) => n + pesa(q, s), 0) - c.mias.reduce((n, q) => n + pesa(q, s) * 1.25, 0) })).filter((k) => k.v > 0.8).sort((a, b) => b.v - a.v), motivo: Motivo = { tipo: 'atacar', texto: 'Lanza el induktor donde más estorba' }, lanza = (pos: Punto): PasoPlan => ({ t: 'indukzion', arma: ind.id, pos })
    const m = notas.find((k) => loVe(p, u, k.s))
    if (m) bs.push({ orden: 'trabar', x: f.x, y: f.y, valor: m.v * c.n.agresion + posicion(c, f, f.x, f.y, 'trabar').valor, hacer: () => [lanza(m.s)], motivo })
    // Es pesada, pero admite Reposicionarse antes.
    if (pa >= 2 && !reaccion && !hizo('reposicionarse') && !hizo('cargar') && notas.length) { const a = alcanzable(p, u, 'reposicionarse', alcanceDe(p, u, 'reposicionarse')); if (a) for (const [id, x, y] of casillas(c, f, a, 0.4)) { const k = notas.slice(0, 4).find((q) => loVe(p, { ...u, pos: { x, y } }, q.s)); if (k) bs.push({ orden: 'trabar', x, y, valor: k.v * c.n.agresion + posicion(c, f, x, y, 'trabar').valor, hacer: () => { const r = ruta('reposicionarse', a, id); return r && [r, lanza(k.s)] }, motivo }) } }
  }
  /* ── acciones únicas que ayudan ── */
  if (!reaccion) for (const x of f.a.acciones) {
    const nombre = normal(x.nombre), g = GUIADAS[nombre]
    if (!g || pa < x.pa || hizo(`u-${nombre}`) || (encima.length && !x.cercaDeEnemigo)) continue
    if (x.vecesPorPunto && p.registro.some((r) => r.punto === p.punto && r.lado === c.yo && r.texto.startsWith(`${u.nombre}: ${x.nombre}`))) continue
    const en = (xs: FichaIA[]) => xs.filter((q) => g.rango === null || Math.hypot(q.x - f.x, q.y - f.y) - q.r - f.r <= g.rango), suma = (q: FichaIA | undefined, v: number, texto: string) => { if (q && v > 0.5) for (const orden of ordenes) bs.push({ orden, x: f.x, y: f.y, valor: v + posicion(c, f, f.x, f.y, orden).valor, hacer: () => [{ t: 'unica', nombre: x.nombre, objetivo: q.id }], motivo: { tipo: 'apoyar', texto } }) }
    const roto = (q: FichaIA) => q.a.heridas - q.h
    if (nombre === 'botiquin' || nombre === 'vitalidad putrida') { const q = en(c.mias).sort((s, t) => roto(t) - roto(s))[0]; if (q && roto(q) >= 3) suma(q, (Math.min(roto(q), 4.5) / q.a.heridas) * q.valor * 0.9, `Cura a ${q.u.nombre}`) }
    else if (nombre === 'miasma venenoso') { const q = en(c.suyas).filter((e) => mirar(c, f.x, f.y, f.r, e.x, e.y, e.r).visible).sort((s, t) => +!!t.u.fichas.veneno - +!!s.u.fichas.veneno || s.h - t.h)[0]; if (q) suma(q, q.u.fichas.veneno ? (q.valor * 1.4) / q.h : 1.6, `Envenena a ${q.u.nombre}`) }
    else if (nombre === 'comunicaciones de batalla') { const q = c.mias.filter((m) => m.id !== f.id && m.lista && !m.u.efectos.some((z) => z.id === 'lpa+')).sort((s, t) => t.valor - s.valor)[0]; suma(q, 3.4, `Da órdenes por voz a ${q?.u.nombre}`) }
    else if (nombre === 'mayal giratorio' && ordenes.includes('trabar') && !hizo('combatir')) { const xs = en(c.suyas), amigos = en(c.mias).filter((q) => q.id !== f.id); if (xs.length) suma(xs[0], xs.reduce((s, q) => s + (q.valor * 2) / q.h, 0) - amigos.reduce((s, q) => s + (q.valor * 2.4) / q.h, 0), `Barre con el mayal a ${xs.length > 1 ? `${xs.length} enemigos` : xs[0].u.nombre}`) }
  }
  /* ── de borradores a planes con ruta comprobada ── */
  const out: Plan[] = []
  for (const b of bs.map((x) => ({ ...x, valor: azar(x.valor) })).sort((x, y) => y.valor - x.valor)) {
    const pasos = b.hacer()
    if (!pasos) continue
    out.push({ unidad: f.id, orden: b.orden, pasos, valor: b.valor, ganancia: b.valor - base, destino: { x: b.x, y: b.y }, motivo: b.motivo })
    if (out.length >= 3) break
  }
  /* sobra un punto: Correr hacia donde más convenga */
  const mejor = out[0]
  if (mejor && !reaccion && !encima.length && !hizo('correr') && mejor.motivo.tipo !== 'cargar') {
    const gasta = mejor.pasos.reduce((s, x) => s + (x.t === 'mover' ? basicas.find((b) => b.id === x.accion)!.pa : x.t === 'unica' ? (f.a.acciones.find((q) => q.nombre === x.nombre)?.pa ?? 1) : 1), 0), pesada = mejor.pasos.some((x) => x.t === 'disparar' && interpretarReglas(f.tiro.find((w) => w.w.id === x.arma)?.w.reglas ?? []).pesada)
    if (gasta < pa && !pesada && !mejor.pasos.some((x) => x.t === 'mover' && x.accion === 'cargar')) {
      const c2 = con(c, f, mejor.destino.x, mejor.destino.y), f2 = c2.mias.find((q) => q.id === f.id)!, u2 = c2.p.unidades.find((q) => q.id === f.id)!, r = alcanzable(c2.p, u2, 'correr', 3), hoy = posicion(c2, f2, f2.x, f2.y, mejor.orden).valor
      let top: [number, number, number, number] | null = null
      if (r) for (const [id, x, y] of casillas(c2, f2, r, 0.5)) { const v = posicion(c2, f2, x, y, mejor.orden).valor - hoy; if (v > 0.35 && (!top || v > top[3])) top = [id, x, y, v] }
      const m = top && r ? ruta('correr', r, top[0], c2, f2) : null
      if (top && m) { mejor.pasos = [...mejor.pasos, m]; mejor.valor += top[3]; mejor.ganancia += top[3]; mejor.destino = { x: top[1], y: top[2] } }
    }
  }
  return out.sort((x, y) => y.valor - x.valor)
}
/** Casillas que merece la pena estudiar: las mejores para la misión y otras repartidas, según el nivel. */
function casillas(c: Campo, f: FichaIA, a: Alcanzable, parte: number): [number, number, number][] {
  const { n, celda, datos } = a.mascara, xs: { id: number; x: number; y: number; v: number }[] = [], fina = c.n.casillas >= 300
  for (let id = 0; id < datos.length; id++) {
    if (!datos[id] || a.coste[id] < 0.6) continue
    const i = id % n, j = (id / n) | 0
    if (!fina && (i + j) % 2) continue
    const x = i * celda, y = j * celda
    xs.push({ id, x, y, v: 0 })
  }
  const tope = Math.max(4, Math.round(c.n.casillas * parte))
  if (xs.length <= tope) return xs.map((q) => [q.id, q.x, q.y])
  for (const q of xs) q.v = mision(c, f, q.x, q.y).valor + c.azar() * 2.5
  xs.sort((p, q) => q.v - p.v)
  const mitad = Math.ceil(tope / 2), resto = xs.slice(mitad), salto = Math.max(1, Math.floor(resto.length / (tope - mitad)))
  return [...xs.slice(0, mitad), ...resto.filter((_, k) => k % salto === 0).slice(0, tope - mitad)].map((q) => [q.id, q.x, q.y])
}
/** Élite: cuánto daño hace la mejor respuesta rival si se ejecuta ese plan. */
export function replica(c: Campo, plan: Plan): number {
  const golpes = new Map<string, number>()
  const yo = c.mias.find((q) => q.id === plan.unidad)!
  for (const x of plan.pasos) if (x.t === 'disparar') { const o = c.suyas.find((q) => q.id === x.blanco), w = yo.tiro.find((q) => q.w.id === x.arma); if (o && w) golpes.set(o.id, (golpes.get(o.id) ?? 0) + esperar(w.perfil, { salv: o.salv, crit: o.crit, cubierto: false, ofuscado: false, resiste: o.resiste }).medio) } else if (x.t === 'combatir') golpes.set(x.blanco, (golpes.get(x.blanco) ?? 0) + 6)
  const p: Partida = { ...c.p, turno: otro(c.yo), activa: null, unidades: c.p.unidades.map((u) => { const g = golpes.get(u.id); return u.id === plan.unidad ? { ...u, pos: plan.destino, orden: plan.orden, lista: false } : g ? { ...u, heridas: Math.max(0, Math.round(u.heridas - g)), caida: u.heridas - g <= 0, lista: u.lista && u.heridas - g > 0 } : u }) }
  const r = crearCampo(p, otro(c.yo), { ...NIVELES.tactico, casillas: 16, ruido: 0, miedo: 0, mision: 0.4, foco: 0 }, () => 0.5)
  // Solo responden los más cercanos: son los que pueden castigar de verdad.
  const cerca = r.mias.filter((q) => q.lista).sort((a, b) => distancia(a, plan.destino) - distancia(b, plan.destino)).slice(0, 5)
  let peor = 0
  for (const q of cerca) { const m = planear(r, q, q.lpa, [], 0, 'trabar')[0]; if (m) peor = Math.max(peor, m.ganancia) }
  return peor
}
