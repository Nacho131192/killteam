/**
 * Comprueba lo que se publica: triángulos por nivel, compresión, tamaños de mapa, peso, orientación, escala y que no haya dos
 * siluetas iguales en un comando. Falla si algo se sale de herramientas/blender/presupuesto.json.
 *   node herramientas/auditar-miniaturas.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const B = JSON.parse(readFileSync('herramientas/blender/presupuesto.json', 'utf8')), R = 'public/miniaturas', I = JSON.parse(readFileSync(join(R, 'indice.json'), 'utf8')), mal = [], kb = (n) => `${(n / 1024).toFixed(0)} KB`
const leer = (f) => { const b = readFileSync(f); if (b.readUInt32LE(0) !== 0x46546c67) throw Error('no es un GLB'); return { j: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), peso: b.length } }
const ktx = (f) => { const b = readFileSync(f); return { ok: b.subarray(1, 7).toString() === 'KTX 20', an: b.readUInt32LE(20), al: b.readUInt32LE(24), niveles: b.readUInt32LE(40), basis: b.readUInt32LE(44) === 1, peso: b.length } }
const porClase = {}, pesos = { ultra: [], alta: [], media: [], baja: [] }
let figuras = 0, total = 0
for (const f of readdirSync('src/data/equipos').filter((x) => x.endsWith('.json'))) {
  const e = JSON.parse(readFileSync(join('src/data/equipos', f), 'utf8')), ie = I.equipos[e.id], firmas = new Map(), suma = { ultra: 0, alta: 0, media: 0, baja: 0 }
  if (!ie) { mal.push(`${e.id}: no está en el índice`); continue }
  for (const a of e.agentes) {
    const k = `${e.id}/${a.id}`, x = ie.agentes[a.id], ruta = join(R, e.id, a.id)
    if (!x || !existsSync(`${ruta}.glb`)) { mal.push(`${k}: sin figura`); continue }
    figuras++
    const { j, peso } = leer(`${ruta}.glb`), tris = j.meshes.map((m) => j.accessors[m.primitives[0].indices].count / 3), lim = B.limites[x.clase], c = (porClase[x.clase] ??= { n: 0, t: [[], [], []], p: [] })
    c.n++; c.p.push(peso); total += peso
    if (!j.extensionsRequired?.includes('KHR_draco_mesh_compression')) mal.push(`${k}: sin Draco`)
    if (tris.length !== 3) mal.push(`${k}: ${tris.length} niveles de detalle`)
    tris.forEach((t, i) => { c.t[i].push(t); if (t > lim[i][1] * 1.001) mal.push(`${k}: LOD${i} con ${t} triángulos, máximo ${lim[i][1]}`); if (t < lim[i][0] * 0.95 && x.clase !== 'tropa') mal.push(`${k}: LOD${i} con ${t} triángulos, mínimo ${lim[i][0]}`) })
    const p = j.accessors[j.meshes[0].primitives[0].attributes.POSITION]
    if (Math.abs(p.min[1]) > 0.06) mal.push(`${k}: los pies quedan a ${p.min[1].toFixed(2)} de la peana`)
    if (x.ojo < 0.25 || x.ojo > p.max[1] + 0.01 || x.ojo > 3.6) mal.push(`${k}: ojos a ${x.ojo}, figura de ${p.max[1].toFixed(2)}`)
    if (firmas.has(x.firma)) mal.push(`${k}: misma silueta que ${firmas.get(x.firma)}`); firmas.set(x.firma, a.id)
    for (const q of Object.keys(suma)) suma[q] += peso
    if (x.clase !== 'tropa' && !x.mapas) mal.push(`${k}: sin mapas horneados`)
    if (x.mapas) for (const [lado, q] of [[2048, 'ultra'], [1024, 'alta'], [512, 'media']]) {
      let s = peso
      for (const [n, l] of [['n', lado], ['o', lado / 2]]) { const t = ktx(`${ruta}-${n}${lado}.ktx2`); s += t.peso; total += t.peso; if (!t.ok || !t.basis) mal.push(`${k}: ${n}${lado} no es KTX2 con Basis`); if (t.an !== l || t.al !== l || t.niveles < 5) mal.push(`${k}: ${n}${lado} mide ${t.an}×${t.al} con ${t.niveles} mipmaps`) }
      suma[q] += s - peso
      if (s > B.pesoMaximo) mal.push(`${k}: ${kb(s)} en ${q}`)
    }
  }
  for (const q of Object.keys(suma)) pesos[q].push([suma[q], e.id])
}
for (const f of readdirSync(join(R, 'escenario'))) { const { j, peso } = leer(join(R, 'escenario', f)), t = j.meshes.map((m) => j.accessors[m.primitives[0].indices].count / 3); total += peso; if (t[0] < 15000 || t[0] > 40000) mal.push(`escenario/${f}: LOD0 con ${t[0]}`); console.log(`escenario/${f}: ${t.join(' / ')} triángulos, ${kb(peso)}`) }
const med = (x) => [...x].sort((a, b) => a - b)[x.length >> 1]
for (const [k, c] of Object.entries(porClase)) console.log(`${k}: ${c.n} figuras; triángulos medianos ${c.t.map(med).join(' / ')}, máximos ${c.t.map((x) => Math.max(...x)).join(' / ')}; geometría mediana ${kb(med(c.p))}`)
for (const [q, xs] of Object.entries(pesos)) { xs.sort((a, b) => b[0] - a[0]); console.log(`descarga de un comando completo en ${q}: mediana ${kb(med(xs.map((x) => x[0])))}, máximo ${kb(xs[0][0])} (${xs[0][1]})`) }
console.log(`${figuras} figuras, ${(total / 1048576).toFixed(0)} MB publicados en total (${statSync(join(R, 'indice.json')).size >> 10} KB de índice)`)
if (mal.length) { console.error(`\n${mal.length} problemas:\n${mal.slice(0, 40).join('\n')}`); process.exit(1) }
console.log('Todo dentro del presupuesto.')
