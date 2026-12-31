import { describe, expect, it } from 'vitest'
import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo, Lado } from '../src/tipos'
import * as M from '../src/motor/partida'
import { resolverOferta, usable, usar, vetoUso } from '../src/motor/usos'

const K = kasrkin as unknown as Equipo, P = plaga as unknown as Equipo
const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)

/** Condiciones que toda partida debe cumplir en cualquier momento. */
export function invariantes(p: M.Partida) {
  const f: string[] = []
  for (const u of p.unidades) {
    const max = M.agenteDe(p, u).heridas
    if (u.heridas < 0 || u.heridas > max) f.push(`${u.id}: heridas ${u.heridas}/${max}`)
    if (u.caida !== (u.heridas === 0)) f.push(`${u.id}: caída incoherente`)
    if (u.caida && u.lista) f.push(`${u.id}: caído y listo`)
  }
  if (p.activa) {
    const u = M.unidad(p, p.activa.unidad)
    if (!u || u.caida) f.push('activa inválida')
    if (p.fase !== 'tiroteo' && !p.activa.libre) f.push('activa fuera de tiroteo')
    if (p.activa.pa < 0) f.push('PA negativos')
  }
  if (p.bandos.some((b) => b.pm < 0)) f.push('PM negativos')
  if (p.fase === 'tiroteo' && !p.activa && !p.ofertas?.length && !p.tanda && !M.listas(p, p.turno).length && !M.puedenReaccionar(p, p.turno).length) f.push('turno sin nada que hacer')
  for (const o of p.objetivos) if (o.portador && M.unidad(p, o.portador).caida) f.push('marcador en manos de un caído')
  return f
}

describe('partidas al azar', () => {
  // Las mismas 200 batallas en cuatro tandas: si una falla se sabe cuál, y ninguna agota el tiempo en un servidor lento.
  it.each([1, 51, 101, 151])('50 batallas desde la semilla %i mantienen los invariantes y terminan', (desde) => {
    for (let s = desde; s < desde + 50; s++) {
      const r = semilla(s * 7919), de = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
      let p = M.crearPartida({ nombre: 'azar', modo: s % 3 ? 'tablero' : 'mesa', mapa: 'nave', critica: 'faros', bandos: [
        { nombre: 'A', equipo: K, agentes: M.listaSugerida(K), objetos: ['u-granadas-humo'], tactica: 'cuna' }, { nombre: 'B', equipo: P, agentes: M.listaSugerida(P), objetos: [], tactica: 'cuna' }] })
      let n = 0
      const paso = (x: M.Suceso) => { p = M.aplicar(p, x); const f = invariantes(p); if (f.length) throw new Error(`semilla ${s}, paso ${n}, ${JSON.stringify(x)}: ${f.join('; ')}`) }
      if (p.fase === 'despliegue') { paso({ t: 'autodesplegar', lado: 0 }); paso({ t: 'autodesplegar', lado: 1 }); paso({ t: 'terminarDespliegue' }) }
      while (p.fase !== 'fin' && n++ < 3000) {
        // Lo que una regla deja pendiente se contesta a cara o cruz, con cualquier elección que valga.
        if (p.ofertas?.length && !p.activa?.libre) { const o = p.ofertas[0], x = usable(p, o.lado, o.id, o.k), actores = x ? p.unidades.filter((u) => u.lado === o.lado && !u.caida && !vetoUso(p, x, u)) : []; for (const e of resolverOferta(p, r() < 0.5 && !!actores.length && !x?.uso.elige, { actor: actores.length ? de(actores).id : undefined }, r)) if (!M.rechazo(p, e)) paso(e) }
        else if (p.tanda) paso({ t: 'finTanda' })
        else if (p.activa?.libre && p.fase !== 'tiroteo') paso({ t: 'terminarActivacion' })
        else if (p.fase === 'iniciativa') paso({ t: 'iniciativa', ganador: r() < 0.5 ? 0 : 1 })
        else if (p.fase === 'gambitos') { const a = de(p.equipos[p.turno].ardides), x = usable(p, p.turno, a.id); if (x?.uso.en === 'gambito') { if (!vetoUso(p, x, null) && [0, 1].every((l) => M.vivas(p, l as Lado).length)) { const amigos = p.unidades.filter((u) => u.lado === p.turno && !u.caida); for (const e of usar(p, x, { u: null, elegido: x.uso.elige?.que === 'enemigo' ? de(p.unidades.filter((u) => u.lado !== p.turno && !u.caida)).id : de(amigos).id }, r).sucesos) if (!M.rechazo(p, e)) paso(e) } else paso({ t: 'pasar', lado: p.turno }) } else r() < 0.3 && p.bandos[p.turno].pm && !p.bandos[p.turno].ardides.includes(a.id) ? paso({ t: 'ardid', lado: p.turno, id: a.id, pm: 1 }) : paso({ t: 'pasar', lado: p.turno }) }
        else if (p.fase === 'puntuacion') paso({ t: 'cerrarPunto' })
        else if (!p.activa) {
          const xs = M.listas(p, p.turno)
          if (xs.length) paso({ t: 'activar', unidad: de(xs).id, orden: r() < 0.6 ? 'trabar' : 'ocultar' })
          else r() < 0.5 ? paso({ t: 'reaccionar', unidad: de(M.puedenReaccionar(p, p.turno)).id }) : paso({ t: 'sinReaccion' })
        } else {
          const b = de(M.basicas), z = r()
          if (z < 0.35 && M.puede(p, b.id).ok) paso({ t: 'accion', id: b.id, nombre: b.nombre, pa: b.pa })
          else if (z < 0.6) { const v = p.unidades.filter((u) => !u.caida); paso({ t: 'dano', unidad: de(v).id, dano: 1 + Math.floor(r() * 7), fuente: 'azar' }) }
          else if (z < 0.65) paso({ t: 'ficha', unidad: de(p.unidades).id, ficha: 'veneno', cambio: 1 })
          else if (z < 0.7) paso({ t: 'curar', unidad: de(p.unidades).id, heridas: 2, fuente: 'azar' })
          else paso({ t: 'terminarActivacion' })
        }
      }
      expect(p.fase, `semilla ${s}`).toBe('fin')
      expect(M.marcador(p, 0 as Lado).bajas).toBeLessThanOrEqual(6)
    }
  })
})
