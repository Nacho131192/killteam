import { appendFileSync } from 'node:fs'
import { it } from 'vitest'
import type { Nivel } from '../../src/motor/partida'
import { NIVELES } from '../../src/ia/niveles'
import { jugar, K, P } from '../simulador'

/** CRUCES="tactico:veterano,elite:tactico" y AJUSTE='{"elite":{"miedo":0.8}}' permiten comparar variantes. */
const CRUCES = (process.env.CRUCES ?? 'veterano:recluta,tactico:veterano,elite:tactico').split(',').map((x) => x.split(':') as [Nivel, Nivel])
for (const [n, c] of Object.entries(JSON.parse(process.env.AJUSTE ?? '{}') as Record<Nivel, object>)) Object.assign(NIVELES[n as Nivel], c)
/** En espejo (mismo equipo en los dos bandos) y cambiando de lado, para medir solo la habilidad. */
export function tanda(n: number, de: number) {
  const partidas = Number(process.env.PARTIDAS ?? 4), salida = process.env.SALIDA ?? 'torneo.txt', desde = Number(process.env.SEMILLA ?? 1000)
  it(`tanda ${n}`, () => {
    let i = 0
    for (const [a, b] of CRUCES) for (let s = 0; s < partidas; s++) for (const cambia of [false, true]) for (const eq of [false, true]) {
      if (i++ % de !== n) continue
      const t = performance.now(), r = jugar(desde + s * 17, cambia ? [b, a] : [a, b], eq ? [P, P] : [K, K]), [x, y] = cambia ? [r.pv[1], r.pv[0]] : r.pv
      appendFileSync(salida, `${a}|${b}|${x}|${y}|${Math.round(performance.now() - t)}|${Math.round(r.peor)}|${eq ? 'P' : 'K'}|${JSON.stringify(cambia ? [r.porBando[1], r.porBando[0]] : r.porBando)}\n`)
    }
  }, 600000)
}
