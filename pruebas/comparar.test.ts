import { describe, expect, it } from 'vitest'
import { azarFijo, compararBlancos, cubierta, semillaDe, TIRADAS } from '../src/motor/comparar'
import * as M from '../src/motor/partida'
import { K, P } from './simulador'
import { calcularDisparo, prepararDisparo, pronosticar, vetoBlanco } from '../src/motor/asalto'
import { explicarRegla, propiasDe } from '../src/motor/glosario'
import integrados from '../src/estado/integrados'

const { armasDe, nuevoDisparo, unidad } = M
/** Un tirador activo con rivales cerca, lejos, tapados y a tiro. */
function hacerPasos(): M.Partida {
  const ag = (e: typeof K, n: number) => e.agentes.filter((a) => a.max > 0).slice(0, n).map((a) => ({ agente: a.id, opcion: null }))
  const p = M.crearPartida({ nombre: 'Prueba', modo: 'tablero', mapa: 'nave', critica: 'faros', bandos: [{ nombre: 'A', equipo: K, tactica: 'cuna', objetos: [], agentes: ag(K, 8) }, { nombre: 'B', equipo: P, tactica: 'muralla', objetos: [], agentes: ag(P, 6) }] })
  const s = [[4, 11], [6.5, 11.2], [8.5, 12.3], [5.5, 4], [8.6, 9.4], [9.4, 14.5], [3, 18], [12.6, 11.5], [17, 11.4], [19.8, 9.4], [21.6, 11.2], [24, 12], [26, 17], [27, 8]]
  p.unidades = p.unidades.map((u, i) => ({ ...u, pos: { x: s[i][0], y: s[i][1] }, orden: i % 2 ? 'ocultar' as const : 'trabar' as const, lista: true }))
  p.fase = 'tiroteo'; p.turno = 0
  return M.aplicar(p, { t: 'activar', unidad: '0-7', orden: 'trabar' })
}

describe('comparativa de blancos', () => {
  const p = hacerPasos(), yo = unidad(p, p.activa!.unidad), w = armasDe(p, yo).find((x) => x.tipo === 'distancia')!
  it('no toca la partida y dice lo mismo cada vez', () => {
    const antes = JSON.stringify(p), a = compararBlancos(p, yo, w), copia = structuredClone(p), b = compararBlancos(copia, unidad(copia, yo.id), w)
    expect(JSON.stringify(p)).toBe(antes)
    expect(b.map((x) => [x.u.id, x.medio, x.baja])).toEqual(a.map((x) => [x.u.id, x.medio, x.baja]))
  })
  it('coincide con el veredicto y el pronóstico del motor', () => {
    const xs = compararBlancos(p, yo, w)
    expect(xs.length).toBeGreaterThan(1)
    for (const x of xs) {
      expect(x.no).toBe(vetoBlanco(p, yo, w, x.u))
      if (x.no) { expect(x.medio).toBe(0); continue }
      const q = pronosticar(p, nuevoDisparo(p, w.id, x.u.id, { ...prepararDisparo(p, yo, w, x.u), manual: false }), TIRADAS, azarFijo(semillaDe(x.u.id)))!
      expect([x.medio, x.baja]).toEqual([q.medio, q.baja])
    }
    // Los que no son válidos van siempre al final.
    const n = xs.findIndex((x) => x.no); if (n >= 0) expect(xs.slice(n).every((x) => x.no)).toBe(true)
  })
  it('el reparto suma uno y cuadra con la media y la probabilidad de baja', () => {
    for (const x of compararBlancos(p, yo, w).filter((y) => !y.no)) {
      expect(x.reparto.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 6)
      expect(x.reparto.reduce((s, v, i) => s + v * i, 0)).toBeCloseTo(x.medio, 6)
      expect(x.reparto.slice(x.u.heridas).reduce((s, v) => s + v, 0)).toBeCloseTo(x.baja, 6)
      const c = calcularDisparo(p, nuevoDisparo(p, w.id, x.u.id, { ...prepararDisparo(p, yo, w, x.u), manual: false }))
      expect(x.reparto.length - 1).toBeLessThanOrEqual(c.ataques * (Math.max(...c.dano) + (c.reglas.devastadora ?? 0)))
    }
  })
  it('nombra la cobertura', () => {
    const u = { orden: 'ocultar' } as never, v = (x: object) => ({ cubierto: false, ofuscado: false, ...x }) as never
    expect([cubierta(null, u), cubierta(v({}), u), cubierta(v({ ofuscado: true }), u), cubierta(v({ cubierto: true }), u), cubierta(v({ cubierto: true }), { orden: 'trabar' } as never)]).toEqual([null, 'limpio', 'ofuscado', 'oculto', 'cubierto'])
  })
})
describe('reglas de arma explicadas', () => {
  it('todas las reglas de arma de los 50 equipos tienen explicación a un toque', () => {
    const sin = integrados.flatMap((e) => e.agentes.flatMap((a) => a.armas.flatMap((w) => w.reglas.filter((r) => !explicarRegla(r, propiasDe(e, a))).map((r) => `${e.id}/${a.id}: ${r}`))))
    expect(integrados).toHaveLength(50)
    expect(sin).toEqual([])
  })
})
describe('rueda de mando', () => {
  it('ninguna opción pisa a otra ni al retrato, haya las que haya', async () => {
    const { repartir } = await import('../src/pantallas/reparto')
    for (let n = 1; n <= 11; n++) {
      const xs = repartir(n)
      expect(xs).toHaveLength(n)
      xs.forEach(([x, y], i) => { expect(Math.abs(x) >= 53 + 31 || Math.abs(y) >= 30 + 31).toBe(true); xs.slice(i + 1).forEach(([a, b]) => expect(Math.abs(x - a) >= 106 || Math.abs(y - b) >= 60).toBe(true)) })
    }
  })
})
