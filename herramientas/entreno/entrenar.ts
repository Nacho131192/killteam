/**
 * Entrena a la IA jugando contra sí misma. En cada vuelta prueba variaciones al azar de sus pesos: una versión con la variación
 * y otra con la contraria se enfrentan con los mismos equipos, terreno y dados, cambiando de lado. Lo que gana marca hacia dónde mover los pesos.
 * De vez en cuando juega contra los de partida con batallas que no ha visto; solo se guarda lo que demuestra ser mejor.
 *
 *   npm run entrenar -- <minutos>      HILOS=10 para repartir más o menos trabajo
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { semillado } from '../../src/motor/azar'
import { BASE, type Pesos } from '../../src/ia/pesos'
import { cuadrilla } from './equipo'
import { equipos, type Encargo, type Fin } from './partidas'

const minutos = +(process.argv[2] ?? 30), hilos = +(process.env.HILOS ?? 10), ARCHIVO = 'src/data/ia-pesos.json', claves = Object.keys(BASE) as (keyof Pesos)[]
const previo = JSON.parse(readFileSync(ARCHIVO, 'utf8')) as { version: number; partidas: number; pesos: Partial<Pesos> }
const azar = semillado(Date.now() % 1e9), normal = () => Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(6.283185 * azar()), c = cuadrilla(hilos, new URL('./obrero.js', import.meta.url))
const aPesos = (t: number[]) => Object.fromEntries(claves.map((k, i) => [k, +(BASE[k] * Math.exp(t[i])).toFixed(4)])) as Pesos
/** Cuánto ha ganado el bando l: PV, y algo por lo que conserva en pie. */
const nota = (r: Fin, l: 0 | 1) => (r.error || !r.heridas ? 0 : Math.tanh((r.pv[l] - r.pv[1 - l]) / 6) + 0.3 * (r.heridas[l] - r.heridas[1 - l]))
/** Dos batallas gemelas con los lados cambiados. */
const gemelas = (semilla: number, x: Partial<Pesos> | null, y: Partial<Pesos> | null, a: string, b: string): Encargo[] => [{ semilla, a, b, ias: ['tactico', 'tactico'], pesos: [x, y], rapido: true }, { semilla, a: b, b: a, ias: ['tactico', 'tactico'], pesos: [y, x], rapido: true }]
let t = claves.map((k) => Math.log((previo.pesos[k] ?? BASE[k]) / BASE[k])), partidas = 0, mejor = { t: [...t], gana: 0 }, fallos = 0
const SIGMA = 0.28, PRUEBAS = 20, inicio = Date.now(), m = t.map(() => 0), v = t.map(() => 0)
async function examen(q: number[], n = 100) {
  const xs = Array.from({ length: n / 2 }, (_, i) => gemelas(900000 + i, aPesos(q), {} , equipos[i % equipos.length], equipos[(i * 13 + 5) % equipos.length])).flat().map((e) => ({ ...e, pesos: e.pesos.map((p) => (p && Object.keys(p).length ? p : BASE)) as [Pesos, Pesos] })), rs = await c.juega(xs)
  let g = 0, p = 0, dif = 0
  rs.forEach((r, i) => { const l = (i % 2) as 0 | 1, d = r.pv[l] - r.pv[1 - l]; dif += d; if (d > 0) g++; else if (d < 0) p++ })
  return { g, p, dif, n: xs.length }
}
// Lo que ya sabía es el listón: solo se sustituye por algo mejor.
if (previo.version) { const e = await examen(t); mejor.gana = e.dif / e.n + (e.g - e.p) / e.n * 3; console.log(`al empezar: ${e.g}-${e.n - e.g - e.p}-${e.p}, ${(e.dif / e.n).toFixed(2)} PV por batalla`) }
for (let it = 1; Date.now() - inicio < minutos * 60000; it++) {
  const ds = Array.from({ length: PRUEBAS }, () => t.map(() => normal())), encargos: Encargo[] = []
  ds.forEach((d) => { for (let k = 0; k < 2; k++) { const s = 1 + Math.floor(azar() * 800000), a = equipos[Math.floor(azar() * equipos.length)], b = k ? a : equipos[Math.floor(azar() * equipos.length)]; encargos.push(...gemelas(s, aPesos(t.map((x, i) => x + SIGMA * d[i])), aPesos(t.map((x, i) => x - SIGMA * d[i])), a, b)) } })
  const rs = await c.juega(encargos)
  partidas += rs.length
  fallos += rs.filter((r) => r.error).length
  for (const r of rs) if (r.error) console.log('ERROR', r.error)
  const ns = ds.map((_, j) => [0, 1, 2, 3].reduce((s, k) => s + nota(rs[j * 4 + k], (k % 2) as 0 | 1), 0) / 4), g = t.map((_, i) => ds.reduce((s, d, j) => s + d[i] * ns[j], 0) / PRUEBAS)
  // Paso con inercia y freno por peso, para que el ruido de los dados no mande.
  t = t.map((x, i) => { m[i] = 0.85 * m[i] + 0.15 * g[i]; v[i] = 0.97 * v[i] + 0.03 * g[i] ** 2; const paso = 0.055 * (m[i] / (1 - 0.85 ** it)) / (Math.sqrt(v[i] / (1 - 0.97 ** it)) + 0.02); return Math.max(-1.6, Math.min(1.6, (x + paso) * 0.998)) })
  if (it % 8 === 0) {
    const e = await examen(t), valor = e.dif / e.n + (e.g - e.p) / e.n * 3
    partidas += e.n
    console.log(`vuelta ${it}, ${partidas} partidas, ${((Date.now() - inicio) / 60000).toFixed(1)} min: contra la de partida ${e.g}-${e.n - e.g - e.p}-${e.p}, ${(e.dif / e.n).toFixed(2)} PV por batalla${valor > mejor.gana ? ' ← mejor' : ''}`)
    if (valor > mejor.gana) { mejor = { t: [...t], gana: valor }; writeFileSync(ARCHIVO, `${JSON.stringify({ version: previo.version + 1, partidas: previo.partidas + partidas, pesos: aPesos(mejor.t) }, null, 1)}\n`) }
    console.log('  ' + claves.map((k, i) => [k, t[i]] as const).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12).map(([k, x]) => `${k} ×${Math.exp(x).toFixed(2)}`).join(', '))
  }
}
console.log(`fin: ${partidas} partidas, ${fallos} errores`)
c.cierra()
