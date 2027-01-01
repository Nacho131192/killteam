import { describe, expect, it } from 'vitest'
import kasrkin from '../../src/data/equipos/kasrkin.json'
import plaga from '../../src/data/equipos/plague-marines.json'
import { compararConPdf } from '../../src/motor/diagnostico'
import type { Equipo } from '../../src/tipos'
import { hay, leer } from './comun'

/** El manual físico manda sobre el PDF: estas cifras se apartan a propósito (docs/REGLAS.md). */
const MANUAL = new Map([['Pistola de plasma (normal)', '3,5'], ['Espada de plaga', '4,5']])

describe.skipIf(!hay)('importador', () => {
  // Los dos equipos integrados sirven de patrón: sus cifras se transcribieron a mano.
  for (const patron of [kasrkin, plaga]) it(`lee ${patron.nombre} igual que la ficha integrada`, async () => {
    const { equipo } = await leer(patron.id)
    expect(equipo.id).toBe(patron.id)
    const armas = new Map(equipo.agentes.flatMap((a) => a.armas).map((w) => [w.nombre.toLowerCase(), w]))
    for (const w of patron.agentes.flatMap((a) => a.armas)) {
      const x = [...armas.values()].filter((v) => v.nombre.toLowerCase() === w.nombre.toLowerCase())
      expect(x.length, w.nombre).toBeGreaterThan(0)
      expect([w.tipo, w.nombre], w.nombre).toEqual([x[0].tipo, w.nombre])
      const mismas = equipo.agentes.flatMap((a) => a.armas).filter((v) => v.nombre.toLowerCase() === w.nombre.toLowerCase())
      expect(mismas.some((v) => v.ataques === w.ataques && v.impactar === w.impactar && String(v.dano) === (patron.id === 'plague-marines' && MANUAL.get(w.nombre) || String(w.dano))), w.nombre).toBe(true)
    }
    expect(equipo.ardides).toHaveLength(8)
    expect(equipo.equipo).toHaveLength(4)
    expect(equipo.composicion.total).toBe(patron.composicion.total)
    expect(equipo.agentes.filter((a) => a.lider)).toHaveLength(1)
  })
})

describe.skipIf(!hay)('verificador contra los PDF', () => {
  for (const e of [kasrkin, plaga]) it(`${e.nombre} coincide cifra a cifra con su PDF`, async () => {
    const xs = compararConPdf(e as unknown as Equipo, (await leer(e.id)).equipo)
    if (process.env.DETALLE) console.log(xs.map((x) => `${x.gravedad} | ${x.donde} | ${x.que}`).join('\n'))
    expect(xs.filter((x) => x.gravedad === 'grave')).toEqual([])
  })
})
