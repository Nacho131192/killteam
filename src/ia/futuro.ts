/**
 * El nivel más alto no se fía de la primera impresión: juega en su cabeza cada plan prometedor, con dados distintos y las respuestas
 * del rival, y se queda con el que mejor deja la mesa. Usa las mismas reglas y la misma información que cualquiera; los dados que imagina
 * no son los que saldrán.
 */
import type { Lado } from '../tipos'
import { semillado } from '../motor/azar'
import { activar, agenteDe, aplicar, controlDe, esLider, gradoBajas, lpaDe, otro, rechazo, unidad, vivas, type Partida } from '../motor/partida'
import { decidir } from './decidir'
import { NIVELES, type Ajuste } from './niveles'
import { PESOS } from './pesos'
import type { Plan } from './planes'

/** Cómo juegan los dos bandos dentro de su cabeza: bien, pero sin entretenerse. */
const IMAGINADO: Ajuste = { ...NIVELES.tactico, casillas: 14, agentes: 4, ruido: 0, futuro: undefined }

/** Cómo de bien está la mesa para un bando: agentes, objetivos, bajas y mando. */
export function balance(p: Partida, yo: Lado): number {
  const w = PESOS, quedan = 4 - p.punto, fin = p.fase !== 'tiroteo' && p.fase !== 'gambitos'
  const bando = (l: Lado) => {
    let s = p.bandos[l].pm * 0.6 + gradoBajas(p, l) * w.grado * 0.9
    for (const u of vivas(p, l)) { const a = agenteDe(p, u); s += (5 + a.heridas * 0.45 + a.lpa * 1.2 + (esLider(p, u) ? 2.5 : 0)) * (0.45 + 0.55 * (u.heridas / a.heridas)) * (0.35 + 0.2 * quedan) + (u.lista && !fin ? 1.6 + (lpaDe(p, u) - a.lpa) : 0) }
    return s + p.bandos[l].pv.critica.reduce((a, b) => a + b, 0) * w.objetivo + p.bandos[l].pv.tactica.reduce((a, b) => a + b, 0) * w.objetivo * 0.8
  }
  // Los objetivos se cobran al acabar el punto: cuanto más cerca del final, más cuenta quién los tiene.
  const activados = 1 - p.unidades.filter((u) => u.lista && !u.caida).length / Math.max(1, p.unidades.filter((u) => !u.caida).length)
  const metas = p.objetivos.reduce((s, o) => { const c = controlDe(p, o); return s + (c === null ? 0 : c === yo ? 1 : -1) }, 0) * w.objetivo * (p.punto === 1 ? 0.45 : 0.55 + 0.5 * activados)
  return bando(yo) - bando(otro(yo)) + metas
}
/** La misma partida sin lo que un bando no puede saber: la táctica del rival es secreta hasta que se enseña. */
export function sinSecretos(p: Partida, yo: Lado): Partida {
  const bandos = [...p.bandos] as Partida['bandos'], r = otro(yo)
  bandos[r] = { ...bandos[r], tactica: 'carta' }
  return { ...p, bandos }
}
/**
 * Dados imaginados sin rachas: cada seis tiradas salen, en desorden, las seis caras. Son los mismos dados de media, pero hacen falta
 * muchas menos partidas para distinguir un plan bueno de una buena tirada.
 */
function sinRachas(semilla: number): () => number {
  const r = semillado(semilla)
  let bolsa: number[] = []
  return () => {
    if (!bolsa.length) { bolsa = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]] } }
    return (bolsa.pop()! + r()) / 6
  }
}
/** Sigue la partida unas activaciones más con dados inventados y devuelve cómo queda. */
function imaginar(p0: Partida, yo: Lado, plan: Plan, activaciones: number, semilla: number): number {
  const azar = sinRachas(semilla), planes: [Plan | null, Plan | null] = [null, null]
  let p: Partida = { ...sinSecretos(p0, yo), ias: ['tactico', 'tactico'], instruccion: false }, hechas = 0, pasos = 0
  const empieza = activar(p, unidad(p, plan.unidad), plan.orden, azar)
  if (rechazo(p, empieza)) return -Infinity
  p = aplicar(p, empieza)
  planes[yo] = plan
  while (pasos++ < 160 && p.punto === p0.punto && ['tiroteo'].includes(p.fase)) {
    let algo = false
    for (const l of [p.turno, otro(p.turno)] as Lado[]) {
      const d = decidir(p, l, 'tactico', planes[l], azar, IMAGINADO)
      if (!d) continue
      planes[l] = d.plan
      for (const s of d.sucesos) { if (s.t === 'dano' && unidad(p, s.unidad).caida) continue; if (rechazo(p, s)) continue; const antes = !!p.activa && !p.activa.libre; p = aplicar(p, s); algo = true; if (antes && !p.activa) hechas++ }
      break
    }
    if (!algo || hechas >= activaciones) break
  }
  return balance(p, yo)
}
/** Ordena los planes por cómo acaban de verdad. `tope` son los milisegundos que puede pensar. */
export function preverPlanes(p: Partida, yo: Lado, planes: Plan[], f: NonNullable<Ajuste['futuro']>, azar: () => number, tope = f.tope): Plan[] {
  if (planes.length < 2) return planes
  const t = performance.now(), base = Math.floor(azar() * 1e9), notas = planes.map((q) => ({ q, s: 0, n: 0 }))
  // Los mismos dados para todos: así se compara el plan y no la suerte. Tras cada vuelta se descartan los peores.
  let vivos = notas
  for (let k = 0; k < f.muestras; k++) {
    for (const x of vivos) { if (performance.now() - t > tope) break; const v = imaginar(p, yo, x.q, f.activaciones, base + k * 7919); x.s += v; x.n++ }
    if (performance.now() - t > tope) break
    if (k >= 1 && vivos.length > 2) vivos = [...vivos].sort((a, b) => b.s / b.n - a.s / a.n).slice(0, Math.ceil(vivos.length * 0.6))
  }
  const media = (x: (typeof notas)[number]) => (x.n ? x.s / x.n : -1e9), max = Math.max(...notas.map((x) => x.n))
  // La primera impresión también cuenta un poco: desempata cuando las previsiones se parecen.
  return notas.filter((x) => x.n >= Math.max(1, max * 0.5)).map((x) => ({ x, v: media(x) + x.q.ganancia * f.fe })).sort((a, b) => b.v - a.v).map((y) => y.x.q)
}
