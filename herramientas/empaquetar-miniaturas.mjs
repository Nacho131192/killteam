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
import sharp from 'sharp'

const args = process.argv.slice(2), lote = args.includes('--lote') ? args[args.indexOf('--lote') + 1].split('/').map(Number) : [0, 1]
const forja = args[0] && !args[0].startsWith('--') ? args[0] : 'forja', destino = 'public/miniaturas'
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.encoder': await draco.createEncoderModule(), 'draco3d.decoder': await draco.createDecoderModule() })
const archivos = existsSync(forja) ? readdirSync(forja).filter((f) => f.endsWith('.glb')).sort() : []

/** Mapa de datos lineales a `lado` puntos, con sus mipmaps. El canal azul de las normales se recalcula en la web. */
async function mapa(png, salida, lado, normal) {
  const { data, info } = await sharp(png).resize(lado, lado, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  // El codificador cuenta su vida por consola; aquí solo interesa el resultado.
  const decir = console.log; console.log = () => {}
  const k = await encodeToKTX2(new Uint8Array(data), { isUASTC: false, generateMipmap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, isNormalMap: normal, qualityLevel: normal ? 150 : 90, compressionLevel: 2, imageDecoder: async () => ({ width: info.width, height: info.height, data: new Uint8Array(data) }) })
  console.log = decir
  writeFileSync(salida, k)
  return k.byteLength
}
const comprimir = async (de, a) => {
  const doc = await io.read(de)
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
  const n = join(forja, `${base}-n.png`)
  let pesos = ''
  if (existsSync(n)) for (const lado of [2048, 1024, 512]) pesos += ` ${lado}:${((await mapa(n, join(dir, `${ag}-n${lado}.ktx2`), lado, true)) / 1024) | 0}+${((await mapa(join(forja, `${base}-o.png`), join(dir, `${ag}-o${lado}.ktx2`), lado / 2, false)) / 1024) | 0}K`
  console.log(base, `${(statSync(join(dir, `${ag}.glb`)).size / 1024) | 0}K${pesos}`)
}
if (args.includes('--indice')) {
  // Solo cambia lo que haya en la forja, así que se puede rehacer un equipo suelto. Índice que lee la app: qué figura corresponde a cada agente, a qué altura mira y de qué va pintada.
  const pinturas = JSON.parse(readFileSync('herramientas/blender/pinturas.json', 'utf8')), previo = join(destino, 'indice.json'), indice = existsSync(previo) ? JSON.parse(readFileSync(previo, 'utf8')) : { version: 1, equipos: {} }, fichas = {}, ficha = (id) => (fichas[id] ??= JSON.parse(readFileSync(`src/data/equipos/${id}.json`, 'utf8')))
  for (const f of archivos) {
    const b = readFileSync(join(forja, f)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), x = j.scenes[0].extras
    const e = (indice.equipos[x.equipo] ??= { familia: ficha(x.equipo).familia, pintura: pinturas[x.equipo], agentes: {} }), a = ficha(x.equipo).agentes.find((q) => q.id === x.agente)
    e.agentes[x.agente] = { cabeza: a.cabeza, oficio: a.atributo, peana: a.peana, ojo: x.ojo, alto: x.alto, clase: x.clase, tris: x.tris, ...(x.horneada ? { mapas: 1 } : {}), firma: x.firma }
  }
  for (const [id, e] of Object.entries(indice.equipos)) { e.pintura = pinturas[id]; e.familia = ficha(id).familia }
  writeFileSync(join(destino, 'indice.json'), JSON.stringify(indice))
  console.log(Object.keys(indice.equipos).length, 'equipos,', archivos.length, 'figuras')
}
