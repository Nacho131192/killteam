import { describe, expect, it } from 'vitest'
import { evaluarVision } from '../src/motor/geometria'
import { clases } from '../src/motor/partida'
import { semillado, terrenoAlAzar } from '../src/motor/azar'
import { crearCampo, mirar } from '../src/ia/campo'
import { NIVELES } from '../src/ia/niveles'
import { montar } from './simulador'

describe('visión rápida de la IA', () => {
  it('coincide con la del motor en casi todas las parejas', () => {
    const tipos: Record<string, number> = {}
    let n = 0, vis = 0, cub = 0, ofu = 0, valido = 0
    for (let s = 1; s <= 30; s++) {
      const azar = semillado(s * 31), t = terrenoAlAzar(azar), m = montar(s, ['tactico', 'tactico']).p, p = { ...m, terreno: t.terreno.map((z, i) => ({ ...z, id: `z${i}` })) }, c = crearCampo(p, 0, NIVELES.tactico, azar)
      for (let i = 0; i < 300; i++) {
        const a = { x: 1 + azar() * 28, y: 1 + azar() * 20, r: 0.55 }, b = { x: 1 + azar() * 28, y: 1 + azar() * 20, r: 0.63 }
        if (Math.hypot(a.x - b.x, a.y - b.y) < 2) continue
        const v = evaluarVision(a, b, p.terreno, clases), f = mirar(c, a.x, a.y, a.r, b.x, b.y, b.r)
        n++
        if (v.visible !== f.visible) vis++
        if (v.cubierto !== f.cubierto) { cub++; tipos[`${v.cubierto ? 'motor' : 'rápida'}: ${v.motivos.join(' + ') || 'nada'}`.replace(/[\d.]+"/g, 'x')] = (tipos[`${v.cubierto ? 'motor' : 'rápida'}: ${v.motivos.join(' + ') || 'nada'}`.replace(/[\d.]+"/g, 'x')] ?? 0) + 1 }
        if ((v.ofuscado && !v.cubierto) !== f.ofuscado) ofu++
        if ((v.visible && !v.cubierto) !== (f.visible && !f.cubierto)) valido++
      }
    }
    const pc = (x: number) => +((x / n) * 100).toFixed(2)
    if (process.env.DETALLE) console.log(Object.entries(tipos).sort((a, b) => b[1] - a[1]).slice(0, 8))
    console.log(`de ${n}: visible ${pc(vis)} %, cubierto ${pc(cub)} %, ofuscado ${pc(ofu)} %, blanco oculto válido ${pc(valido)} %`)
    expect(pc(vis)).toBeLessThan(1.5)
    expect(pc(cub)).toBeLessThan(1.5)
    expect(pc(ofu)).toBeLessThan(2.5)
  })
})
