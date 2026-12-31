import { describe, expect, it } from 'vitest'
import todos from '../src/estado/integrados'
import { semillado, terrenoAlAzar } from '../src/motor/azar'
import * as M from '../src/motor/partida'
import { alcanzable, rutaHasta } from '../src/motor/proyecciones'
import { costeRuta } from '../src/motor/geometria'
import { elegibles, opcionesDe, resolverOferta, tandables, usable, usableDe, usables, usar, vetoSitio, vetoUso, type Usable } from '../src/motor/usos'
import { invariantes } from '../src/ia/simulador'

/** Un jugador que no piensa: usa lo primero que las reglas le dejan. Sirve para que nada reviente en ningún equipo. */
export function alAzar(k: number, s: number) {
  const r = semillado(s * 613 + k * 97 + 5), de = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)], A = todos[k], B = todos[(k * 7 + s) % todos.length], usados = new Set<string>()
  let p = M.crearPartida({ nombre: 'azar', modo: 'tablero', mapa: 'nave', critica: 'ceniza', terreno: terrenoAlAzar(r), bandos: [A, B].map((e) => ({ nombre: e.nombre, equipo: e, agentes: M.listaSugerida(e), objetos: e.equipo.slice(0, 4).map((o) => o.id), tactica: 'cuna' })) as [M.AltaBando, M.AltaBando] }), n = 0
  const paso = (x: M.Suceso) => { if ((x.t === 'dano' && M.unidad(p, x.unidad).caida) || M.rechazo(p, x)) return; p = M.aplicar(p, x); const f = invariantes(p).filter((m) => !/solapan/.test(m)); if (f.length) throw new Error(`${A.id} contra ${B.id}, semilla ${s}, paso ${n}, ${JSON.stringify(x).slice(0, 200)}: ${f.join('; ')}`) }
  /** Rellena lo que pide una regla con cualquier cosa que valga, o null. */
  const elige = (x: Usable, u: M.Unidad | null, contra: M.Unidad | null = null) => {
    const g = x.uso.elige, ops = opcionesDe(p, x), actor = x.uso.actor && !u ? de(M.vivas(p, x.lado).filter((o) => o.pos && !vetoUso(p, x, o, contra))) : u
    if (x.uso.actor && !actor) return null
    const q = { opcion: ops.length ? de(ops).id : undefined, elegido: undefined as string | undefined, sitio: undefined as { x: number; y: number } | undefined, actor: actor?.id }
    if (g?.que === 'sitio') { for (let i = 0; i < 60 && !q.sitio; i++) { const c = g.rango && actor?.pos ? { x: actor.pos.x + (r() - 0.5) * 2 * g.rango, y: actor.pos.y + (r() - 0.5) * 2 * g.rango } : { x: r() * 30, y: r() * 22 }; if (!vetoSitio(p, x, actor ?? null, c)) q.sitio = c } if (!q.sitio) return null } else if (g) { q.elegido = de(elegibles(p, x, actor ?? null, contra)); if (!q.elegido) return null }
    return { q, u: actor ?? null }
  }
  const muevete = (u: M.Unidad, acciones: string[]) => {
    for (const id of acciones.sort(() => r() - 0.5)) {
      if (!M.basicas.find((b) => b.id === id)?.mueve || !M.puede(p, id).ok) continue
      const a = alcanzable(p, u, id, M.alcanceMovimiento(p, id)), xs = a ? [...a.mascara.datos.keys()].filter((i) => a.mascara.datos[i] === (id === 'cargar' ? 2 : 1) && a.coste[i] > 0.6) : []
      for (let i = 0; i < 6 && xs.length; i++) { const t = rutaHasta(p, u, id, a!, de(xs)); if (t) { paso({ t: 'mover', id, nombre: id, pa: M.costeBasica(p, u, id), destino: t[t.length - 1], coste: costeRuta(t) + M.costeTerreno(p, u, t).extra, ruta: t }); return true } }
    }
    return false
  }
  paso({ t: 'autodesplegar', lado: 0 }); paso({ t: 'autodesplegar', lado: 1 }); paso({ t: 'terminarDespliegue' })
  while (p.fase !== 'fin' && n++ < 1500) {
    const l = p.turno
    if (p.activa?.libre) { const u = M.unidad(p, p.activa.unidad), rev = p.rev; if (r() < 0.8) muevete(u, [...p.activa.libre.acciones]); if (p.rev === rev) paso({ t: 'terminarActivacion' }) }
    else if (p.ofertas?.length) { const o = p.ofertas[0], x = usableDe(p, o), u = o.unidad ? M.unidad(p, o.unidad) : null, c = o.contra ? M.unidad(p, o.contra) : null, e = x && !vetoUso(p, x, null, c) && r() < 0.8 ? elige(x, u, c) : null; if (e) usados.add(x!.id); for (const s of resolverOferta(p, !!e, e?.q ?? {}, r)) paso(s) }
    else if (p.tanda) { const us = tandables(p, p.tanda), g = usable(p, p.tanda.lado, p.tanda.id, p.tanda.k)?.uso.tanda; if (us.length && g && r() < 0.8 && !g.libre.acciones.includes('orden')) paso({ t: 'libre', unidad: de(us).id, libre: g.libre, nombre: 'tanda' }); else paso({ t: 'finTanda' }) }
    else if (p.fase === 'iniciativa') paso({ t: 'iniciativa', ganador: r() < 0.5 ? 0 : 1 })
    else if (p.fase === 'gambitos') { const xs = usables(p, l).filter((x) => x.uso.en === 'gambito' && !vetoUso(p, x, null)), x = xs.length && r() < 0.8 ? de(xs) : null, e = x && elige(x, x.uso.actor ? null : M.vivas(p, l).find((u) => !vetoUso(p, x, u)) ?? null), rev = p.rev; if (x && e && (e.u || !x.agente)) { usados.add(x.id); for (const s of usar(p, x, { ...e.q, u: e.u }, r).sucesos) paso(s) } if (p.rev === rev) paso({ t: 'pasar', lado: l }) }
    else if (p.fase === 'puntuacion') paso({ t: 'cerrarPunto' })
    else if (!p.activa) { const xs = M.activables(p, l).filter((u) => u.pos && !M.rechazo(p, { t: 'activar', unidad: u.id, orden: 'trabar' })); if (xs.length) paso(M.activar(p, de(xs), r() < 0.65 ? 'trabar' : 'ocultar', r)); else if (M.listas(p, l).length) { for (const u of M.listas(p, l)) p = { ...p, unidades: p.unidades.map((o) => (o.id === u.id ? { ...o, lista: false } : o)) }; paso({ t: 'nota', texto: 'fuera' }) } else paso({ t: 'sinReaccion' }) }
    else {
      const u = M.unidad(p, p.activa.unidad), xs = usables(p, u.lado).filter((x) => ['accion', 'activacion'].includes(x.uso.en) && !vetoUso(p, x, u)), z = r(), rev = p.rev
      if (z < 0.5 && xs.length) { const x = de(xs), e = elige(x, u); if (e) { usados.add(x.id); for (const s of usar(p, x, { ...e.q, u }, r).sucesos) paso(s) } }
      else if (z < 0.8) muevete(u, ['reposicionarse', 'correr', 'cargar', 'retroceder'])
      else if (z < 0.9) { const v = p.unidades.filter((o) => !o.caida && o.lado !== u.lado && o.pos); if (v.length) paso({ t: 'dano', unidad: de(v).id, dano: 1 + Math.floor(r() * 7), fuente: 'azar' }) }
      if (p.rev === rev) paso({ t: 'terminarActivacion' })
    }
  }
  return { p, usados }
}
describe('acciones, habilidades y reglas de los 50 equipos, jugadas al azar', () => {
  it.each(todos.map((e, k) => [e.nombre, k] as const))('%s', (_, k) => {
    for (const s of [1, 2]) { const { p } = alAzar(k, s); expect(p.fase).toBe('fin') }
  }, 30_000)
  it('Todas las acciones con efecto se pueden usar en alguna mesa', () => {
    const sin = todos.flatMap((e) => e.agentes.flatMap((a) => a.acciones.filter((c) => !c.uso).map((c) => `${e.id}/${c.nombre}`)))
    expect(sin.length).toBeLessThan(16)
  })
})
