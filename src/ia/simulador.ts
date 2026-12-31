/** Batallas completas entre dos IA, comprobando reglas e invariantes en cada paso. La usan las pruebas y la app. */
import type { Equipo, Lado } from '../tipos'
import { semillado, terrenoAlAzar } from '../motor/azar'
import * as M from '../motor/partida'
import { comandoIA, decidir } from './decidir'
import type { Ajuste } from './niveles'
import type { Plan } from './planes'

export const TOPE_PASOS = 2500
export function montarSimulacion(semilla: number, ias: [M.Nivel, M.Nivel], equipos: [Equipo, Equipo]) {
  const azar = semillado(semilla * 7919 + 13)
  const p = M.crearPartida({ nombre: 'Simulación', modo: 'tablero', mapa: 'nave', critica: ['faros', 'ceniza', 'cierre'][semilla % 3], terreno: semilla % 2 ? terrenoAlAzar(azar) : undefined, ias, bandos: ([0, 1] as Lado[]).map((l) => ({ nombre: `${ias[l]}`, equipo: equipos[l], ...comandoIA(equipos[l], ias[l], azar) })) as [M.AltaBando, M.AltaBando] })
  return { p, azar }
}
/** Lo que debe cumplirse siempre, pase lo que pase en la mesa. */
export function invariantes(p: M.Partida): string[] {
  const f: string[] = []
  for (const u of p.unidades) {
    const max = M.agenteDe(p, u).heridas
    if (!(u.heridas >= 0 && u.heridas <= max)) f.push(`${u.id}: heridas ${u.heridas}`)
    if (u.caida !== (u.heridas === 0)) f.push(`${u.id}: caída incoherente`)
    if (u.caida && u.lista) f.push(`${u.id}: caído y listo`)
    if (u.pos && !(Number.isFinite(u.pos.x) && Number.isFinite(u.pos.y) && u.pos.x >= 0 && u.pos.x <= 30 && u.pos.y >= 0 && u.pos.y <= 22)) f.push(`${u.id}: fuera del tablero`)
  }
  if (p.activa && !p.activa.libre && p.fase !== 'tiroteo') f.push('activa fuera de tiroteo')
  if (p.activa && p.activa.pa < 0) f.push('PA negativos')
  if (p.bandos.some((b) => b.pm < 0)) f.push('PM negativos')
  if (p.bandos.some((b) => [...b.pv.critica, ...b.pv.tactica].some((x) => x < 0 || x > 6))) f.push('PV fuera de rango')
  if (p.punto < 1 || p.punto > 4) f.push(`punto ${p.punto}`)
  for (const o of p.objetivos) if (o.portador && M.unidad(p, o.portador).caida) f.push('marcador en manos de un caído')
  const vs = p.unidades.filter((u) => !u.caida && u.pos)
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) { const a = M.disco(p, vs[i])!, b = M.disco(p, vs[j])!; if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.05) f.push(`${vs[i].id} y ${vs[j].id} se solapan`) }
  return f
}
export interface Simulada { p: M.Partida; pasos: number; /** Milisegundos de la decisión más lenta */ peor: number; cuenta: Record<string, number>; porBando: [Record<string, number>, Record<string, number>]; pv: [number, number]; /** Qué reglas ha usado cada bando y cuántas veces */ usados: [Record<string, number>, Record<string, number>] }
/** Lanza un error con la semilla y el paso si algo se bloquea, se repite sin fin o deja la mesa incoherente. */
export function simular(semilla: number, ias: [M.Nivel, M.Nivel], equipos: [Equipo, Equipo], ajustes?: [Ajuste, Ajuste]): Simulada {
  const m = montarSimulacion(semilla, ias, equipos), azar = m.azar, planes: [Plan | null, Plan | null] = [null, null], cuenta: Record<string, number> = {}, porBando: Simulada['porBando'] = [{}, {}], sube = (l: Lado, k: string, n = 1) => { porBando[l][k] = (porBando[l][k] ?? 0) + n }, mal = (x: string) => new Error(`semilla ${semilla} (${ias.join(' contra ')}), paso ${pasos}: ${x}`)
  const usados: Simulada['usados'] = [{}, {}]
  let p = m.p, pasos = 0, peor = 0
  while (p.fase !== 'fin') {
    if (pasos++ > TOPE_PASOS) throw mal(`no termina (fase ${p.fase}, punto ${p.punto})`)
    let hecho = false
    for (const l of [p.turno, M.otro(p.turno)] as Lado[]) {
      const t = performance.now(), d = decidir(p, l, ias[l], planes[l], azar, ajustes?.[l])
      peor = Math.max(peor, performance.now() - t)
      if (!d) continue
      planes[l] = d.plan
      let algo = 0
      for (const s of d.sucesos) {
        // Al aplicar daño encadenado, un agente puede haber caído ya: ese suceso sobra.
        if (s.t === 'dano' && M.unidad(p, s.unidad).caida) continue
        if (s.t === 'activar') sube(l, s.orden)
        if (s.t === 'mover' || s.t === 'accion') sube(l, s.id)
        if (s.t === 'usar') { sube(l, 'usos'); usados[l][s.id] = (usados[l][s.id] ?? 0) + 1 }
        if (s.t === 'dano') sube(M.otro(M.unidad(p, s.unidad).lado), s.fuente === 'veneno' || s.fuente === 'sobrecalentamiento' ? 'otroDano' : 'dano', Math.min(s.dano, M.unidad(p, s.unidad).heridas))
        const no = M.rechazo(p, s)
        if (no) throw mal(`${no} en ${JSON.stringify(s).slice(0, 200)}`)
        const rev = p.rev
        p = M.aplicar(p, s)
        if (p.rev !== rev + 1) throw mal(`${s.t} no avanza la revisión`)
        algo++
        const k = s.t === 'mover' ? s.id : s.t === 'accion' ? s.id.split('-')[0] : s.t
        cuenta[k] = (cuenta[k] ?? 0) + 1
        const f = invariantes(p)
        if (f.length) throw mal(`tras ${s.t}: ${f.join('; ')}`)
      }
      if (!algo) throw mal(`decisión vacía en ${p.fase}`)
      hecho = true
      break
    }
    if (!hecho) throw mal(`nadie decide (fase ${p.fase}, turno ${p.turno}, asalto ${p.asalto?.tipo})`)
  }
  for (const l of [0, 1] as Lado[]) { const x = M.marcador(p, l, true); sube(l, 'pvCritica', x.critica); sube(l, 'pvTactica', x.tactica); sube(l, 'pvBajas', x.bajas) }
  return { p, pasos, peor, cuenta, porBando, usados, pv: [M.marcador(p, 0, true).total, M.marcador(p, 1, true).total] }
}
