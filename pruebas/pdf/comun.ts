import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-ignore: compilación «legacy» de pdf.js para Node
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import lista from '../../src/data/catalogo.json'
import { leerEquipo } from '../../src/importador/leerPdf'
import { interpretarReglas } from '../../src/motor/reglasArma'

const catalogo = lista.equipos
export const dir = 'pdf-oficiales/equipos'
export const hay = existsSync(dir)
export const LOTES = 6
export const leer = async (id: string) => leerEquipo(await getDocument({ data: new Uint8Array(readFileSync(`${dir}/${id}.pdf`)), verbosity: 0 }).promise, OPS, catalogo, '')

/** Cada archivo de prueba lee una parte de la carpeta; vitest los reparte entre procesos. */
export function lote(n: number) {
  describe.skipIf(!hay)(`lote ${n + 1}`, () => {
    it('lee sus PDF', async () => {
      const filas: string[] = [], fallos: string[] = [], raras: string[] = []
      for (const f of readdirSync(dir).filter((_, i) => i % LOTES === n)) {
        const id = f.replace('.pdf', ''), { equipo: e, fichas } = await leer(id)
        const armas = e.agentes.flatMap((a) => a.armas), lideres = e.agentes.filter((a) => a.lider).length
        raras.push(...armas.flatMap((w) => interpretarReglas(w.reglas).otras))
        if (id !== e.id) fallos.push(`${id}: identificado como ${e.id}`)
        if (fichas < 5 || e.agentes.length < 4) fallos.push(`${id}: ${fichas} fichas`)
        if (armas.some((w) => !(w.ataques > 0 && w.impactar >= 2 && w.impactar <= 6 && w.dano.every((d) => d >= 0)))) fallos.push(`${id}: arma con cifras imposibles`)
        if (e.agentes.some((a) => !(a.lpa >= 0 && a.lpa <= 4 && a.mov >= 0 && a.salv >= 2 && a.salv <= 6 && a.heridas > 0))) fallos.push(`${id}: atributos imposibles`)
        filas.push([id, `fichas ${fichas}`, `ag ${e.agentes.length}`, `lid ${lideres}`, `arm ${armas.length} (c${armas.filter((w) => w.tipo === 'cuerpo').length})`, `sin ${e.agentes.filter((a) => !a.armas.length).length}`, `reg ${e.reglas.length}`, `ard ${e.ardides.filter((a) => a.fase === 'estrategia').length}/${e.ardides.filter((a) => a.fase === 'tiroteo').length}`, `eq ${e.equipo.length}`, `tot ${e.composicion.total}`, `arq ${e.arquetipos.length}`, e.avisos!.join('; ')].join(' | '))
      }
      if (process.env.INFORME_PDF) writeFileSync(`${process.env.INFORME_PDF}.${n}`, filas.join('\n') + '\n# ' + raras.join(' ~ ') + '\n')
      expect(fallos).toEqual([])
    })
  })
}
