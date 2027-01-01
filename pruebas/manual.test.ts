/** Lo que dicen las fotos del manual físico (páginas 18-34 y 36-38). Mandan sobre cualquier otra fuente; ver docs/REGLAS.md. */
import { describe, expect, it } from 'vitest'
import todos from '../src/estado/integrados'
import { repartirDefensa } from '../src/motor/dados'
import * as M from '../src/motor/partida'

const eq = (x: string) => todos.find((e) => e.id === x)!
function mesa(a = 'angels-of-death', b = 'plague-marines') {
  const p = M.crearPartida({ nombre: 'Manual', modo: 'tablero', mapa: 'nave', critica: 'faros', terreno: { suelo: 'nave', terreno: [], objetivos: [[15, 11], [8, 20], [22, 2]] }, bandos: [eq(a), eq(b)].map((x) => ({ nombre: x.nombre, equipo: x, agentes: M.listaSugerida(x), objetos: [], tactica: 'cuna' })) } as unknown as M.Alta)
  p.unidades.forEach((u) => { u.pos = { x: u.lado ? 28 : 2, y: 1.5 + +u.id.split('-')[1] * 2 }; u.orden = 'trabar' })
  return { ...p, punto: 1, fase: 'tiroteo', turno: 0, iniciativa: 0 } as M.Partida
}
const arma = (e: string, a: string, w: string) => { const x = eq(e).agentes.find((q) => q.id === a)!.armas.find((q) => q.id === w)!; return [x.ataques, x.impactar, ...x.dano] }

describe('manual físico', () => {
  it('cifras de las fichas fotografiadas', () => {
    const c = eq('angels-of-death').agentes.find((a) => a.id === 'capitan-marine-espacial')!
    expect([c.lpa, c.mov, c.salv, c.heridas]).toEqual([3, 6, 3, 15])
    expect(arma('angels-of-death', c.id, 'pistola-de-plasma-normal')).toEqual([4, 3, 4, 6])
    expect(arma('angels-of-death', c.id, 'pistola-de-plasma-sobrecarga')).toEqual([4, 3, 5, 6])
    expect(arma('angels-of-death', c.id, 'puno-de-energia')).toEqual([5, 3, 5, 7])
    expect(arma('angels-of-death', 'sargento-intercesor', 'rifle-bolter')).toEqual([4, 2, 3, 4])
    expect(arma('angels-of-death', 'combatiente-intercesor-de-asalto', 'espada-sierra')).toEqual([5, 3, 4, 5])
    expect(arma('angels-of-death', 'tirador-intercesor-pesado', 'bolter-pesado-concentrado')).toEqual([5, 3, 4, 5])
    expect(arma('plague-marines', 'campeon', 'pistola-de-plasma-normal')).toEqual([4, 3, 4, 6])
    expect(arma('plague-marines', 'campeon', 'espada-de-plaga')).toEqual([5, 3, 4, 6])
    expect(arma('plague-marines', 'tirador-pesado', 'regurgitador-de-plaga')).toEqual([5, 2, 3, 3])
  })
  it('controla el objetivo quien tiene más miniaturas, aunque sumen menos LPA', () => {
    const p = mesa('angels-of-death', 'death-korps'), o = p.objetivos[0], [a] = p.unidades.filter((u) => u.lado === 0), [b, c] = p.unidades.filter((u) => u.lado === 1)
    a.pos = { x: 15, y: 9.3 }; b.pos = { x: 13.4, y: 12 }; expect(M.controlDe(p, o)).toBe(0)
    c.pos = { x: 16.6, y: 12 }; c.efectos = []; expect(M.controlDe(p, o)).toBe(1)
    // Una batalla empezada con la regla anterior la conserva hasta el final.
    const vieja = { ...p, control: undefined }, suma = (l: number) => [a, b, c].filter((u) => u.lado === l).reduce((s, u) => s + M.lpaDe(p, u), 0)
    expect(M.controlDe(vieja, o)).toBe(suma(0) === suma(1) ? null : suma(0) > suma(1) ? 0 : 1)
  })
  it('quien lleva el marcador lo controla y nadie se lo disputa; si cae, lo suelta', () => {
    const p = mesa(), a = p.unidades.find((u) => u.lado === 0)!, rivales = p.unidades.filter((u) => u.lado === 1).slice(0, 2)
    a.pos = { x: 15, y: 9.3 }; rivales.forEach((u, i) => { u.pos = { x: 13.3 + i * 3.4, y: 11.8 } }); p.objetivos[0].portador = a.id
    expect(M.controlDe(p, p.objetivos[0])).toBe(0)
    const q = M.aplicar(p, { t: 'dano', unidad: a.id, dano: 60, fuente: 'prueba' });
    expect(q.objetivos[0].portador).toBeNull()
    // El marcador queda donde cayó: se acercan y es suyo.
    q.unidades.filter((u) => u.lado === 1).slice(0, 2).forEach((u, i) => { u.pos = { x: q.objetivos[0].x - 1.7 + i * 3.4, y: q.objetivos[0].y } }); expect(M.controlDe(q, q.objetivos[0])).toBe(1)
  })
  it('un crítico lo para otro crítico o dos normales', () => {
    const r = (ca: number, na: number, cd: number, nd: number) => { const x = repartirDefensa({ criticos: ca, normales: na }, { criticos: cd, normales: nd }, [3, 4]); return x.criticos + x.normales }
    expect([r(1, 0, 0, 1), r(1, 0, 0, 2), r(1, 0, 1, 0), r(0, 1, 1, 0), r(0, 1, 0, 1)]).toEqual([1, 0, 0, 0, 0])
  })
})
