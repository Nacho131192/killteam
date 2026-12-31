/** Batallas sueltas para medir: node dist-entreno/medir.js <partidas> <nivelA> <nivelB> [equipo,equipo…] */
import { writeFileSync } from 'node:fs'
import { cuadrilla } from './equipo'
import { equipos, type Encargo } from './partidas'
import type { Nivel } from '../../src/motor/partida'
const [n = '50', a = 'tactico', b = 'tactico', solo = '', rapido = '', cambio = ''] = process.argv.slice(2), xs: Encargo[] = [], de = solo ? solo.split(',') : equipos
for (let i = 0; i < +n; i++) { const m = de[(i >> 1) % de.length], r = process.env.ESPEJO ? m : equipos[(((i >> 1) * 17 + 11 + Math.floor((i >> 1) / de.length) * 7) % equipos.length)], cruz = i % 2; xs.push({ semilla: 1000 + (i >> 1), a: cruz ? r : m, b: cruz ? m : r, ias: (cruz ? [b, a] : [a, b]) as [Nivel, Nivel], pesos: [null, null], rapido: !!rapido, cambios: cambio ? (cruz ? [JSON.parse(cambio), null] : [null, JSON.parse(cambio)]) : undefined }) }
const c = cuadrilla(+(process.env.HILOS ?? 10), new URL('./obrero.js', import.meta.url)), t = Date.now(), rs = await c.juega(xs)
let g = 0, e = 0, p = 0, dif = 0, usos = 0; const mal = new Map<string, number>()
rs.forEach((r, i) => { if (r.error) { mal.set(r.error, (mal.get(r.error) ?? 0) + 1); return } const l = i % 2, d = r.pv[l] - r.pv[1 - l]; dif += d; usos += r.usos[l]; if (d > 0) g++; else if (d < 0) p++; else e++ })
const ms = rs.map((r) => r.ms).sort((x, y) => x - y)
console.log(`${a} contra ${b}: ${g}-${e}-${p}, diferencia ${dif} PV en ${rs.length}, usos por batalla ${(usos / rs.length).toFixed(1)}, mediana ${ms[ms.length >> 1].toFixed(0)} ms, peor ${ms[ms.length - 1].toFixed(0)} ms, total ${((Date.now() - t) / 1000).toFixed(0)} s`)
for (const [k, v] of mal) console.log(`ERROR ×${v}: ${k}`)
if (process.env.USADOS) { const m: Record<string, number> = {}; rs.forEach((r, i) => r.usados?.forEach((q, l) => { const eq = l ? xs[i].b : xs[i].a; for (const [k, v] of Object.entries(q)) m[`${eq}|${k}`] = (m[`${eq}|${k}`] ?? 0) + v })); writeFileSync(process.env.USADOS, JSON.stringify(m)) }
c.cierra()
