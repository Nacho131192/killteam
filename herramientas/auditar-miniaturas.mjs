/**
 * Comprueba lo que se publica, figura a figura: triángulos por nivel, esqueleto y pesos, UV, caras del revés, mapas y espacio de
 * color, peso, escala y que no haya dos siluetas iguales en un comando. Falla si algo se sale de presupuesto.json.
 * Las figuras de fases anteriores (sin `real` en el índice) no llevan esqueleto ni color horneado: se les pide lo que traían.
 *   node herramientas/auditar-miniaturas.mjs [--lote 0/6]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'

const args = process.argv.slice(2), N = 8
if (!args.includes('--lote')) {
  // Ocho procesos a la vez: descomprimir y repasar cada malla en serie tardaría varios minutos.
  const r = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok) => { const h = spawn(process.execPath, [process.argv[1], '--lote', `${i}/${N}`]); let s = '', e = ''; h.stdout.on('data', (d) => (s += d)); h.stderr.on('data', (d) => (e += d)); h.on('close', (c) => ok(c === 0 ? JSON.parse(s) : { mal: [`lote ${i}: ${e.slice(-400)}`], clases: {}, pesos: {}, figuras: 0, total: 0, notas: [] })) })))
  const med = (x) => [...x].sort((a, b) => a - b)[x.length >> 1], kb = (n) => `${(n / 1024).toFixed(0)} KB`, mal = r.flatMap((x) => x.mal), clases = {}, pesos = {}
  for (const x of r) { for (const [k, c] of Object.entries(x.clases)) { const d = (clases[k] ??= { t: [[], [], []], p: [] }); c.t.forEach((v, i) => d.t[i].push(...v)); d.p.push(...c.p) } for (const [k, v] of Object.entries(x.pesos)) (pesos[k] ??= []).push(...v) }
  r.flatMap((x) => x.notas).forEach((n) => console.log(n))
  for (const [k, c] of Object.entries(clases)) console.log(`${k}: ${c.p.length} figuras; triángulos medianos ${c.t.map(med).join(' / ')}, máximos ${c.t.map((x) => Math.max(...x)).join(' / ')}; geometría mediana ${kb(med(c.p))}`)
  for (const [q, xs] of Object.entries(pesos)) { xs.sort((a, b) => b[0] - a[0]); console.log(`descarga de un comando completo en ${q}: mediana ${kb(med(xs.map((x) => x[0])))}, máximo ${kb(xs[0][0])} (${xs[0][1]})`) }
  console.log(`${r.reduce((s, x) => s + x.figuras, 0)} figuras, ${(r.reduce((s, x) => s + x.total, 0) / 1048576).toFixed(0)} MB publicados en total`)
  if (mal.length) { console.error(`\n${mal.length} problemas:\n${mal.slice(0, 50).join('\n')}`); process.exit(1) }
  console.log('Todo dentro del presupuesto.')
  process.exit(0)
}
const [lote, lotes] = args[args.indexOf('--lote') + 1].split('/').map(Number)
const B = JSON.parse(readFileSync('herramientas/blender/presupuesto.json', 'utf8')), R = 'public/miniaturas', I = JSON.parse(readFileSync(join(R, 'indice.json'), 'utf8')), mal = [], notas = []
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() })
const ktx = (f) => { const b = readFileSync(f), d = b.readUInt32LE(48); return { ok: b.subarray(1, 7).toString() === 'KTX 20', an: b.readUInt32LE(20), niveles: b.readUInt32LE(40), basis: b.readUInt32LE(44) === 1, srgb: b[d + 4 + 10] === 2, peso: b.length } }
const clases = {}, pesos = { ultra: [], alta: [], media: [], baja: [] }
let figuras = 0, total = 0
const equipos = readdirSync('src/data/equipos').filter((x) => x.endsWith('.json'))
const familias = Object.fromEntries(readdirSync(join(R, 'clips')).map((f) => { const b = readFileSync(join(R, 'clips', f)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); return [f.slice(0, -4), new Set(j.nodes.map((n) => n.name))] }))
for (const f of equipos.filter((_, i) => i % lotes === lote)) {
  const e = JSON.parse(readFileSync(join('src/data/equipos', f), 'utf8')), ie = I.equipos[e.id], firmas = new Map(), suma = { ultra: 0, alta: 0, media: 0, baja: 0 }
  if (!ie) { mal.push(`${e.id}: no está en el índice`); continue }
  for (const a of e.agentes) {
    const k = `${e.id}/${a.id}`, x = ie.agentes[a.id], ruta = join(R, e.id, a.id)
    if (!x || !existsSync(`${ruta}.glb`)) { mal.push(`${k}: sin figura`); continue }
    figuras++
    const peso = statSync(`${ruta}.glb`).size, doc = await io.read(`${ruta}.glb`), ms = doc.getRoot().listMeshes(), lim = B.limites[x.clase], c = (clases[x.clase] ??= { t: [[], [], []], p: [] }), piel = doc.getRoot().listSkins()[0]
    c.p.push(peso); total += peso
    if (!doc.getRoot().listExtensionsUsed().some((q) => q.extensionName === 'KHR_draco_mesh_compression')) mal.push(`${k}: sin Draco`)
    if (ms.length !== 3) { mal.push(`${k}: ${ms.length} niveles de detalle`); continue }
    const nueva = !!x.real
    if (nueva && !piel) { mal.push(`${k}: sin esqueleto`); continue }
    const huesos = piel?.listJoints() ?? []
    if (huesos.some((h) => h.getRotation().some((v, i) => Math.abs(v - (i === 3 ? 1 : 0)) > 1e-5))) mal.push(`${k}: hay huesos girados, los clips no le valdrían`)
    if (nueva && (!familias[x.familia] || huesos.filter((h) => familias[x.familia].has(h.getName())).length < 2)) mal.push(`${k}: su familia ${x.familia} no lo mueve`)
    ms.sort((p, q) => p.getName().localeCompare(q.getName())).forEach((m, i) => {
      const p = m.listPrimitives()[0], A = (n) => p.getAttribute(n)?.getArray(), id = p.getIndices().getArray(), t = id.length / 3, P = A('POSITION'), N = A('NORMAL'), U = A('TEXCOORD_0'), W = A('WEIGHTS_0'), J = A('JOINTS_0')
      c.t[i].push(t)
      if (t > lim[i][1] * 1.001) mal.push(`${k}: LOD${i} con ${t} triángulos, máximo ${lim[i][1]}`)
      if (t < lim[i][0] * 0.95 && x.clase !== 'tropa' && nueva) mal.push(`${k}: LOD${i} con ${t} triángulos, mínimo ${lim[i][0]}`)
      if (!nueva) return
      if (!W || !J || !U) { mal.push(`${k}: LOD${i} sin pesos o sin UV`); return }
      let reves = 0, area = 0, fuera = 0, pmal = 0
      const nw = p.getAttribute('WEIGHTS_0').getNormalized(), v = [0, 0, 0]
      for (let q = 0; q < id.length; q += 3) {
        const [s, r, o] = [id[q], id[q + 1], id[q + 2]], ax = P[r * 3] - P[s * 3], ay = P[r * 3 + 1] - P[s * 3 + 1], az = P[r * 3 + 2] - P[s * 3 + 2], bx = P[o * 3] - P[s * 3], by = P[o * 3 + 1] - P[s * 3 + 1], bz = P[o * 3 + 2] - P[s * 3 + 2], n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], l = Math.hypot(...n)
        for (let w = 0; w < 3; w++) v[w] = N[s * 3 + w] + N[r * 3 + w] + N[o * 3 + w]
        if (l > 1e-7 && (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / l < -0.3) reves += l
        area += Math.abs((U[r * 2] - U[s * 2]) * (U[o * 2 + 1] - U[s * 2 + 1]) - (U[o * 2] - U[s * 2]) * (U[r * 2 + 1] - U[s * 2 + 1])) / 2; v.superficie = (v.superficie ?? 0) + l
      }
      for (let q = 0; q < U.length; q++) if (U[q] < -0.002 || U[q] > 1.002) fuera++
      for (let q = 0; q < W.length; q += 4) { const s = (W[q] + W[q + 1] + W[q + 2] + W[q + 3]) / (nw ? 255 : 1); if (Math.abs(s - 1) > 0.05) pmal++; for (let w = 0; w < 4; w++) if (J[q + w] >= huesos.length) pmal++ }
      if (reves / v.superficie > (i === 2 ? 0.06 : 0.015)) mal.push(`${k}: LOD${i} con el ${((reves / v.superficie) * 100).toFixed(1)} % de la superficie del revés`)
      if (!i && area > 0.98) mal.push(`${k}: la UV se solapa, ocupa ${(area * 100).toFixed(0)} % del atlas`)
      if (fuera) mal.push(`${k}: LOD${i} con ${fuera} coordenadas fuera del atlas`)
      if (pmal) mal.push(`${k}: LOD${i} con ${pmal} pesos mal`)
      if (!i) { let y = 9; for (let q = 1; q < P.length; q += 3) y = Math.min(y, P[q]); if (Math.abs(y) > 0.06) mal.push(`${k}: los pies quedan a ${y.toFixed(2)} de la peana`) }
    })
    if (nueva && huesos.some((h) => h.getName() === 'cabeza') && /^(astartes|insignia)/.test(x.clase) && (x.ojo < 0.9 || x.ojo > 1.78)) mal.push(`${k}: ojos a ${(x.ojo * 25.4).toFixed(0)} mm, fuera de escala`)
    if (x.ojo < 0.25 || x.ojo > x.alto + 0.01 || x.ojo > 3.6) mal.push(`${k}: ojos a ${x.ojo}, figura de ${x.alto}`)
    if (firmas.has(x.firma)) mal.push(`${k}: misma silueta que ${firmas.get(x.firma)}`); firmas.set(x.firma, a.id)
    for (const q of Object.keys(suma)) suma[q] += peso
    for (const [lado, q] of [[2048, 'ultra'], [1024, 'alta'], [512, 'media']]) {
      const l = nueva ? Math.min(lado, x.mapas) : x.mapas ? lado : 0
      for (const [n, d] of l ? [['n', l], ['c', l], ['o', l / 2]].filter(([n]) => nueva || n !== 'c') : []) {
        const r = `${ruta}-${n}${l}.ktx2`
        if (!existsSync(r)) { mal.push(`${k}: falta ${n}${l}`); continue }
        const t = ktx(r); suma[q] += t.peso; if (l === lado) total += t.peso
        if (!t.ok || !t.basis) mal.push(`${k}: ${n}${l} no es KTX2 con Basis`)
        if (t.an !== d || t.niveles < 5) mal.push(`${k}: ${n}${l} mide ${t.an} con ${t.niveles} mipmaps`)
        if (t.srgb !== (n === 'c')) mal.push(`${k}: ${n}${l} en el espacio de color equivocado`)
      }
      if (peso * 8 > B.pesoMaximo * 8) mal.push(`${k}: pesa demasiado`)
    }
  }
  for (const q of Object.keys(suma)) pesos[q].push([suma[q], e.id])
}
if (lote === 0) for (const f of readdirSync(join(R, 'escenario'))) { const b = readFileSync(join(R, 'escenario', f)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), t = j.meshes.map((m) => j.accessors[m.primitives[0].indices].count / 3); total += b.length; if (t[0] < 15000 || t[0] > 40000) mal.push(`escenario/${f}: LOD0 con ${t[0]}`); notas.push(`escenario/${f}: ${t.join(' / ')} triángulos`) }
process.stdout.write(JSON.stringify({ mal, clases, pesos, figuras, total, notas }))
