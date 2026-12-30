import type { Lectura } from './leerPdf'
import { leerEquipo } from './leerPdf'
import { catalogo, esEquipo, guardarEquipo, integrado } from '../estado/equipos'
import { guardarRetrato } from '../estado/retratos'
import type { Equipo } from '../tipos'
import { normal } from '../motor/reglasArma'
import { explicar, migrarEquipo } from '../motor/versiones'

/** pdf.js pesa: solo se descarga al importar. */
let motor: Promise<typeof import('pdfjs-dist')> | null = null
const cargarMotor = () => (motor ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([m, w]) => { m.GlobalWorkerOptions.workerSrc = w.default; return m }))

export async function importarArchivo(f: File, conRetratos: boolean): Promise<Equipo> {
  if (/\.json$/i.test(f.name) || f.type === 'application/json') {
    const l = migrarEquipo(JSON.parse(await f.text()))
    if (!l.ok && l.motivo === 'nueva') throw new Error(explicar(l, 'Este equipo'))
    const x: unknown = l.ok ? l.valor : null
    if (!esEquipo(x)) throw new Error('El JSON no describe un equipo. Exporta uno desde su página para ver el formato.')
    const e: Equipo = { ...x, origen: 'propio' }
    await guardarEquipo(e)
    return e
  }
  const pdfjs = await cargarMotor()
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise
  try {
    const l = await leerEquipo(doc as never, pdfjs.OPS as unknown as Record<string, number>, catalogo, f.name)
    if (!l.equipo.agentes.length) throw new Error('No contiene fichas de agente. Comprueba que es el PDF de reglas de un equipo.')
    const base = integrado(l.equipo.id)
    if (base) {
      // El equipo integrado trae automatismos que el PDF no describe: solo se aprovechan sus retratos.
      if (conRetratos) await sacarRetratos(doc as never, { ...l, recortes: asignarRetratos(base, l) })
      const dia = (x: string) => { const m = x.match(/(\d+)\/(\d+)\/(\d+)/); return m ? Number(m[3] + m[2].padStart(2, '0') + m[1].padStart(2, '0')) : 0 }
      return { ...base, avisos: [dia(l.equipo.actualizado) > dia(base.actualizado) ? `Este PDF es del ${l.equipo.actualizado} y la ficha de la app, del ${base.actualizado}. Se añaden los retratos; en «Revisar datos» puedes ver qué cifras han cambiado.` : 'La app ya trae este equipo con sus reglas: solo se añaden los retratos.'] }
    }
    await guardarEquipo(l.equipo)
    if (conRetratos) await sacarRetratos(doc as never, l)
    return l.equipo
  } finally { await doc.loadingTask.destroy() }
}
/** Lee un PDF sin guardar nada: solo para contrastarlo con los datos de la app. */
export async function leerParaComparar(f: File): Promise<Equipo> {
  const pdfjs = await cargarMotor(), doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise
  try {
    const { equipo } = await leerEquipo(doc as never, pdfjs.OPS as unknown as Record<string, number>, catalogo, f.name)
    if (!equipo.agentes.length) throw new Error('No contiene fichas de agente. Comprueba que es el PDF de reglas de un equipo.')
    return equipo
  } finally { await doc.loadingTask.destroy() }
}
/** Empareja cada agente integrado con la ficha del PDF cuyo nombre más se le parece. */
export function asignarRetratos(base: Equipo, l: Lectura): Lectura['recortes'] {
  const quitar = new Set([...palabras(base.nombre), 'marine', 'de', 'del', 'la', 'el'])
  const limpias = (s: string) => palabras(s).filter((w) => !quitar.has(w))
  return base.agentes.flatMap((a) => {
    const mias = limpias(a.nombre.replace(/\(.*\)/, ''))
    const nota = (id: string) => { const b = limpias(id); return mias.filter((w) => b.includes(w)).length / Math.max(1, mias.length, b.length) }
    const r = [...l.recortes].sort((x, y) => nota(y.agente) - nota(x.agente))[0]
    return r && nota(r.agente) > 0 ? [{ ...r, agente: a.id }] : []
  })
}
const palabras = (s: string) => normal(s).split(/[^a-z0-9]+/).filter(Boolean)

/** Recorta el retrato de la cabecera de cada ficha y lo guarda solo en este navegador. */
async function sacarRetratos(doc: { getPage(n: number): Promise<any> }, l: Lectura) {
  const escala = 5
  for (const pagina of new Set(l.recortes.map((r) => r.pagina))) {
    const p = await doc.getPage(pagina), v = p.getViewport({ scale: escala }), c = document.createElement('canvas')
    c.width = v.width; c.height = v.height
    // 'print' no espera a requestAnimationFrame: así la importación sigue aunque cambies de pestaña.
    await p.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: v, intent: 'print' }).promise
    for (const r of l.recortes.filter((x) => x.pagina === pagina)) {
      const lado = r.al * escala, o = document.createElement('canvas')
      o.width = o.height = 240
      o.getContext('2d')!.drawImage(c, (r.x + (r.an - r.al) / 2) * escala, r.y * escala, lado, lado, 0, 0, 240, 240)
      const b = await new Promise<Blob | null>((ok) => o.toBlob(ok, 'image/webp', 0.86))
      if (b) await guardarRetrato(l.equipo.id, r.agente, b)
    }
  }
}
