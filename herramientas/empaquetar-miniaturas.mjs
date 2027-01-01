/**
 * Lleva lo que sale de Blender a la web: geometría con Draco, mapas con KTX2/Basis Universal y un índice ligero.
 *   node herramientas/empaquetar-miniaturas.mjs [carpeta de la forja] [--lote 0/6] [--todo] [--indice]
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { KHRDracoMeshCompression } from '@gltf-transform/extensions'
import { dedup, prune, weld } from '@gltf-transform/functions'
import draco from 'draco3dgltf'
import { encodeToKTX2 } from 'ktx2-encoder'
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'
import sharp from 'sharp'

const decir = console.log, args = process.argv.slice(2), lote = args.includes('--lote') ? args[args.indexOf('--lote') + 1].split('/').map(Number) : [0, 1]
const forja = args[0] && !args[0].startsWith('--') ? args[0] : 'forja', destino = 'public/miniaturas'
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.encoder': await draco.createEncoderModule(), 'draco3d.decoder': await draco.createDecoderModule() })
const archivos = existsSync(forja) ? readdirSync(forja).filter((f) => f.endsWith('.glb')).sort() : []

const METAS = JSON.parse(readFileSync('herramientas/blender/presupuesto.json', 'utf8')).metas
await S.ready
/**
 * Un nivel más ligero. El simplificador elige vértices que ya existen, así que la UV, las normales, el material y los pesos del
 * esqueleto llegan intactos: los tres niveles comparten textura y animación.
 */
function aligerar(doc, prim, meta, nombre, piel) {
  const a = (n) => prim.getAttribute(n).getArray(), P = Float32Array.from(a('POSITION')), N = a('NORMAL'), U = a('TEXCOORD_0'), C = a('COLOR_0'), I = Uint32Array.from(prim.getIndices().getArray()), n = P.length / 3
  const at = new Float32Array(n * 6); for (let i = 0; i < n; i++) at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1], C[i * 4] * 15], i * 6)
  let J = I
  for (const [err, flags] of [[0.02, []], [0.05, ['Permissive']], [0.15, ['Permissive', 'Prune']], [1, ['Permissive', 'Prune']]]) { ;[J] = S.simplifyWithAttributes(I, P, 3, at, 6, [0.5, 0.5, 0.5, 0.35, 0.35, 2], null, meta * 3, err, flags); if (J.length / 3 <= meta * 1.06) break }
  const nuevo = new Map(), idx = new Uint32Array(J.length); J.forEach((v, i) => { let k = nuevo.get(v); if (k === undefined) nuevo.set(v, (k = nuevo.size)); idx[i] = k })
  const buf = doc.getRoot().listBuffers()[0], q = doc.createPrimitive().setMaterial(prim.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf))
  for (const s of prim.listSemantics()) { const o = prim.getAttribute(s), z = o.getElementSize(), v = o.getArray(), w = new v.constructor(nuevo.size * z); for (const [de, a2] of nuevo) for (let c = 0; c < z; c++) w[a2 * z + c] = v[de * z + c]; q.setAttribute(s, doc.createAccessor().setType(o.getType()).setNormalized(o.getNormalized()).setArray(w).setBuffer(buf)) }
  const nodo = doc.createNode(nombre).setMesh(doc.createMesh(nombre).addPrimitive(q)); if (piel) nodo.setSkin(piel)
  doc.getRoot().listScenes()[0].addChild(nodo)
}
/** Mapa a `lado` puntos, con sus mipmaps: sRGB en el color, lineal en normales y ORM. */
async function mapa(png, salida, lado, normal, color = false) {
  const { data, info } = await sharp(png).resize(lado, lado, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  // El codificador cuenta su vida por consola; aquí solo interesa el resultado.
  console.log = () => {}
  const k = await encodeToKTX2(new Uint8Array(data), { isUASTC: false, generateMipmap: true, isPerceptual: color, isSetKTX2SRGBTransferFunc: color, isNormalMap: normal, qualityLevel: normal ? 130 : color ? 140 : 90, compressionLevel: 2, imageDecoder: async () => ({ width: info.width, height: info.height, data: new Uint8Array(data) }) })
  writeFileSync(salida, k)
  return k.byteLength
}
const leerGlb = (f) => { const b = readFileSync(f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) }
const comprimir = async (de, a) => {
  const doc = await io.read(de), m0 = doc.getRoot().listMeshes()[0], x = doc.getRoot().listScenes()[0].getExtras()
  // Las figuras llegan con su nivel máximo; los otros dos se sacan de él.
  if (doc.getRoot().listSkins().length) { const piel = doc.getRoot().listSkins()[0], m = METAS[x.clase], t = m0.listPrimitives()[0].getIndices().getCount() / 3; for (const i of [1, 2]) aligerar(doc, m0.listPrimitives()[0], Math.round(Math.min(m[i], t * [1, 0.5, 0.24][i])), `LOD${i}`, piel) }
  await doc.transform(dedup(), weld(), prune({ keepExtras: true, keepAttributes: true }))
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({ method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 1, decodeSpeed: 5, quantizationBits: { POSITION: 12, NORMAL: 8, COLOR: 8, TEX_COORD: 12, GENERIC: 8 } })
  writeFileSync(a, await io.writeBinary(doc))
}
if (lote[0] === 0 && existsSync(join(forja, 'escenario'))) { mkdirSync(join(destino, 'escenario'), { recursive: true }); for (const f of readdirSync(join(forja, 'escenario'))) await comprimir(join(forja, 'escenario', f), join(destino, 'escenario', f)) }
if (!args.includes('--indice')) for (const f of archivos.filter((_, i) => i % lote[1] === lote[0])) {
  const base = f.slice(0, -4), [eq, ag] = base.split('--'), dir = join(destino, eq)
  // Lo que ya está empaquetado y no ha cambiado se salta; con --todo se rehace.
  const hecho = join(dir, `${ag}.glb`)
  if (!args.includes('--todo') && existsSync(hecho) && statSync(hecho).mtimeMs > statSync(join(forja, f)).mtimeMs) continue
  mkdirSync(dir, { recursive: true })
  await comprimir(join(forja, f), join(dir, `${ag}.glb`))
  let pesos = ''
  if (existsSync(join(forja, `${base}-c.png`))) {
    const { width } = await sharp(join(forja, `${base}-c.png`)).metadata()
    for (const lado of [2048, 1024, 512].filter((l) => l <= width)) pesos += ` ${lado}:${(await Promise.all([['n', lado], ['c', lado], ['o', lado / 2]].map(([t, l]) => mapa(join(forja, `${base}-${t}.png`), join(dir, `${ag}-${t}${lado}.ktx2`), l, t === 'n', t === 'c')))).map((b) => (b / 1024) | 0).join('+')}K`
  }
  decir(base, `${(statSync(join(dir, `${ag}.glb`)).size / 1024) | 0}K${pesos}`)
}
if (args.includes('--indice')) {
  // Solo cambia lo que haya en la forja, así que se puede rehacer un equipo suelto. Índice que lee la app: qué figura corresponde a cada agente, a qué altura mira y de qué va pintada.
  const pinturas = JSON.parse(readFileSync('herramientas/blender/pinturas.json', 'utf8')), previo = join(destino, 'indice.json'), indice = existsSync(previo) ? { ...JSON.parse(readFileSync(previo, 'utf8')), version: 2 } : { version: 2, equipos: {} }, fichas = {}, ficha = (id) => (fichas[id] ??= JSON.parse(readFileSync(`src/data/equipos/${id}.json`, 'utf8')))
  for (const f of archivos) {
    const x = leerGlb(join(forja, f)).scenes[0].extras
    const e = (indice.equipos[x.equipo] ??= { familia: ficha(x.equipo).familia, pintura: pinturas[x.equipo], agentes: {} }), a = ficha(x.equipo).agentes.find((q) => q.id === x.agente)
    const g = leerGlb(join(destino, x.equipo, `${x.agente}.glb`))
    e.agentes[x.agente] = { cabeza: a.cabeza, oficio: a.atributo, peana: a.peana, ojo: x.ojo, alto: x.alto, clase: x.clase, familia: x.familia, ...(x.dos ? { dos: 1 } : {}), ...(x.real ? { real: 1 } : {}), pose: x.pose, tris: g.meshes.map((m) => g.accessors[m.primitives[0].indices].count / 3), mapas: x.clase === 'tropa' ? 1024 : 2048, firma: x.firma }
  }
  for (const [id, e] of Object.entries(indice.equipos)) { e.pintura = pinturas[id]; e.familia = ficha(id).familia }
  writeFileSync(join(destino, 'indice.json'), JSON.stringify(indice))
  decir(Object.keys(indice.equipos).length, 'equipos,', archivos.length, 'figuras')
}
