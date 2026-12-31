import { describe, expect, it } from 'vitest'
import { caraArriba, CARAS, componer, girar, lanzar, VALOR_CARA, vestirCara, type Giro } from '../src/ui/fisicaDados'
import { dadosQuietos, empiezaTirada } from '../src/estado/tirada'

const azarDe = (s: number) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
const pose = (c: ReturnType<typeof lanzar>, k: number, i: number) => { const o = (k * c.n + i) * 7; return { p: [...c.datos.slice(o, o + 3)], q: [...c.datos.slice(o + 3, o + 7)] as Giro } }

describe('bandeja de dados', () => {
  it('la cara que acaba arriba siempre enseña el valor que decidió el motor', () => {
    for (let s = 1; s <= 60; s++) {
      const n = 1 + (s % 10), c = lanzar(n, 5 + (s % 6), 2.8, azarDe(s), s % 2 ? 1 : -1)
      for (let i = 0; i < n; i++) for (let valor = 1; valor <= 6; valor++) {
        const { q } = pose(c, c.cuadros - 1, i), final = componer(q, vestirCara(valor, c.arriba[i]))
        expect(VALOR_CARA[caraArriba(final)]).toBe(valor)
        expect(girar(final, CARAS[VALOR_CARA.indexOf(valor)])[1]).toBeGreaterThan(0.999)
      }
    }
  })
  it('los dados se paran a tiempo, dentro de la bandeja y sin saltos', () => {
    let largas = 0
    for (let s = 1; s <= 80; s++) {
      const n = 1 + (s % 9), ancho = 5 + (s % 7), c = lanzar(n, ancho, 2.8, azarDe(s * 7))
      if ((c.cuadros - 1) * c.paso > 2.25) largas++
      expect((c.cuadros - 1) * c.paso).toBeLessThan(2.4)
      for (let i = 0; i < n; i++) {
        const f = pose(c, c.cuadros - 1, i)
        expect(Math.abs(f.p[0])).toBeLessThan(ancho / 2); expect(Math.abs(f.p[2])).toBeLessThan(1.4)
        expect(f.p.every(Number.isFinite)).toBe(true)
        // Al apoyarse no puede verse un volteo: el último ajuste es imperceptible.
        const a = pose(c, c.cuadros - 2, i), d = Math.abs(a.q.reduce((t, x, k) => t + x * f.q[k], 0))
        expect(2 * Math.acos(Math.min(1, d))).toBeLessThan(0.75)
      }
      expect(c.golpes.length).toBeGreaterThan(0)
    }
    expect(largas).toBeLessThan(20)
  })
  it('quien espera a los dados sigue al pararse el último, y nunca se queda colgado', async () => {
    const a = empiezaTirada(), b = empiezaTirada()
    let listo = false
    const q = dadosQuietos().then(() => { listo = true })
    a(); a(); await Promise.resolve(); expect(listo).toBe(false)
    b(); await q; expect(listo).toBe(true)
    const c = empiezaTirada(), t = Date.now(); await dadosQuietos(60); expect(Date.now() - t).toBeLessThan(400); c()
  })
})
