import { appendFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ORDEN_NIVELES } from '../../src/ia/niveles'
import * as M from '../../src/motor/partida'
import { jugar, leyendaLigera, K, P } from '../simulador'

leyendaLigera()

/** Todos los cruces de dificultad y de equipo. RONDAS=4 multiplica la muestra; SEMILLA la cambia. */
export function estres(n: number, de: number) {
  const rondas = Number(process.env.RONDAS ?? 1), base = Number(process.env.SEMILLA ?? 1), casos: [number, M.Nivel, M.Nivel, number][] = []
  for (let r = 0; r < rondas; r++) for (const a of ORDEN_NIVELES) for (const b of ORDEN_NIVELES) for (let e = 0; e < 4; e++) casos.push([base + casos.length * 31, a, b, e])
  describe(`estrés ${n + 1} de ${de}`, () => {
    it.each(casos.filter((_, i) => i % de === n))('semilla %i: %s contra %s, equipos %i', (s, a, b, e) => {
      const t = performance.now(), r = jugar(s, [a, b], [e & 1 ? P : K, e & 2 ? P : K])
      expect(r.p.fase).toBe('fin')
      expect(r.p.punto).toBe(4)
      // La partida terminada se guarda y se vuelve a leer sin cambiar.
      const l = M.leerPartida(JSON.parse(JSON.stringify(r.p)))
      expect(l.ok && [M.marcador(l.valor, 0), M.marcador(l.valor, 1)]).toEqual([M.marcador(r.p, 0), M.marcador(r.p, 1)])
      if (process.env.SALIDA) appendFileSync(process.env.SALIDA, `${a}|${b}|${e}|${r.pasos}|${Math.round(r.peor)}|${Math.round(performance.now() - t)}\n`)
    })
  })
}
