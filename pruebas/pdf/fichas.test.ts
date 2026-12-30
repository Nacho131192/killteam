import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-ignore: compilación «legacy» de pdf.js para Node
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { comprobar, curar, type Curado } from '../../herramientas/curar'
import { dir, hay, leer } from './comun'

const carpeta = 'herramientas/equipos', solo = process.env.EQUIPO?.split(','), ids = existsSync(carpeta) ? readdirSync(carpeta).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).filter((x) => !solo || solo.includes(x)) : []
const crudo = async (id: string) => { const d = await getDocument({ data: new Uint8Array(readFileSync(`${dir}/${id}.pdf`)), verbosity: 0 }).promise; let s = ''; for (let n = 1; n <= d.numPages; n++) s += ` ${(await (await d.getPage(n)).getTextContent()).items.map((i: object) => (i as { str?: string }).str ?? '').join(' ')}`; return s }
/** Cada equipo integrado se contrasta con su PDF: cifras, armas, composición y que ningún texto esté copiado. INTEGRAR=1 escribe los JSON de la app. */
describe.skipIf(!hay || !ids.length)('fichas curadas', () => {
  it.each(ids)('%s', async (id) => {
    const c = JSON.parse(readFileSync(`${carpeta}/${id}.json`, 'utf8')) as Curado, { equipo } = await leer(id), r = comprobar(equipo, c, await crudo(id))
    if (process.env.INFORME) writeFileSync(`${process.env.INFORME}.${id}`, [`== ${id}: ${r.errores.length} errores, ${r.avisos.length} avisos`, ...r.errores.map((x) => `ERROR  ${x}`), ...r.avisos.map((x) => `aviso  ${x}`)].join('\n') + '\n')
    if (process.env.INTEGRAR && !r.errores.length) writeFileSync(`src/data/equipos/${id}.json`, JSON.stringify(curar(equipo, c), null, 1) + '\n')
    expect(r.errores).toEqual([])
  })
})
