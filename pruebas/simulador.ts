import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo, Lado } from '../src/tipos'
import * as M from '../src/motor/partida'
import { semillado, terrenoAlAzar } from '../src/motor/azar'
import { comandoIA, decidir } from '../src/ia/decidir'
import type { Plan } from '../src/ia/planes'

export const K = kasrkin as unknown as Equipo, P = plaga as unknown as Equipo
export function montar(semilla: number, ias: [M.Nivel, M.Nivel], equipos: [Equipo, Equipo] = [K, P]) {
  const azar = semillado(semilla * 7919 + 13)
  const p = M.crearPartida({ nombre: 'sim', modo: 'tablero', mapa: 'nave', critica: ['faros', 'ceniza', 'cierre'][semilla % 3], terreno: semilla % 2 ? terrenoAlAzar(azar) : undefined, ias, bandos: ([0, 1] as Lado[]).map((l) => ({ nombre: `${ias[l]}`, equipo: equipos[l], ...comandoIA(equipos[l], ias[l], azar) })) as [M.AltaBando, M.AltaBando] })
  return { p, azar }
}
export function invariantes(p: M.Partida) {
  const f: string[] = []
  for (const u of p.unidades) { const max = M.agenteDe(p, u).heridas; if (u.heridas < 0 || u.heridas > max) f.push(`${u.id}: heridas`); if (u.caida !== (u.heridas === 0)) f.push(`${u.id}: caída incoherente`); if (u.caida && u.lista) f.push(`${u.id}: caído y listo`) }
  if (p.activa && p.fase !== 'tiroteo') f.push('activa fuera de tiroteo')
  if (p.bandos.some((b) => b.pm < 0)) f.push('PM negativos')
  const vs = p.unidades.filter((u) => !u.caida && u.pos)
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) { const a = M.disco(p, vs[i])!, b = M.disco(p, vs[j])!; if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.05) f.push(`${vs[i].id} y ${vs[j].id} se solapan`) }
  return f
}
/** Juega una batalla entera entre dos IA, comprobando reglas e invariantes en cada paso. */
export function jugar(semilla: number, ias: [M.Nivel, M.Nivel], equipos?: [Equipo, Equipo]) {
  const m = montar(semilla, ias, equipos), azar = m.azar, planes: [Plan | null, Plan | null] = [null, null], cuenta: Record<string, number> = {}, porBando: [Record<string, number>, Record<string, number>] = [{}, {}], sube = (l: Lado, k: string, n = 1) => { porBando[l][k] = (porBando[l][k] ?? 0) + n }
  let p = m.p, pasos = 0, peor = 0
  while (p.fase !== 'fin') {
    if (pasos++ > 2500) throw new Error(`semilla ${semilla}: no termina (fase ${p.fase}, punto ${p.punto})`)
    let hecho = false
    for (const l of [p.turno, M.otro(p.turno)] as Lado[]) {
      const t = performance.now(), d = decidir(p, l, ias[l], planes[l], azar)
      peor = Math.max(peor, performance.now() - t)
      if (!d) continue
      planes[l] = d.plan
      for (const s of d.sucesos) {
        // Al aplicar daño encadenado, un agente puede haber caído ya: ese suceso sobra.
        if (s.t === 'dano' && M.unidad(p, s.unidad).caida) continue
        if (s.t === 'activar') sube(l, s.orden)
        if (s.t === 'mover') sube(l, s.id)
        if (s.t === 'accion') sube(l, s.id)
        if (s.t === 'dano') sube(M.otro(M.unidad(p, s.unidad).lado), s.fuente === 'veneno' || s.fuente === 'sobrecalentamiento' ? 'otroDano' : 'dano', Math.min(s.dano, M.unidad(p, s.unidad).heridas))
        const no = M.rechazo(p, s)
        if (no) throw new Error(`semilla ${semilla}, paso ${pasos}: ${no} en ${JSON.stringify(s).slice(0, 200)}`)
        p = M.aplicar(p, s)
        cuenta[s.t === 'mover' ? s.id : s.t === 'accion' ? s.id.split('-')[0] : s.t] = (cuenta[s.t === 'mover' ? s.id : s.t === 'accion' ? s.id.split('-')[0] : s.t] ?? 0) + 1
        const f = invariantes(p)
        if (f.length) throw new Error(`semilla ${semilla}, paso ${pasos}, ${s.t}: ${f.join('; ')}`)
      }
      hecho = true
      break
    }
    if (!hecho) throw new Error(`semilla ${semilla}: nadie decide (fase ${p.fase}, turno ${p.turno}, asalto ${p.asalto?.tipo})`)
  }
  for (const l of [0, 1] as Lado[]) { const m = M.marcador(p, l, true); sube(l, 'pvCritica', m.critica); sube(l, 'pvTactica', m.tactica); sube(l, 'pvBajas', m.bajas) }
  return { p, pasos, peor, cuenta, porBando, pv: [M.marcador(p, 0, true).total, M.marcador(p, 1, true).total] as [number, number] }
}
