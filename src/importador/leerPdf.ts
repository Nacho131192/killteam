/**
 * Lee un PDF oficial de reglas de equipo que ya tienes y lo convierte en un Equipo.
 * Todo ocurre en el navegador: nada se envía a ningún servidor.
 */
import type { AccionUnica, Agente, Ardid, Arma, Atributo, Cabeza, Equipo, EquipoObjeto, FichaCatalogo, Habilidad } from '../tipos'
import { normal } from '../motor/reglasArma'

export interface Trozo { x: number; y: number; w: number; h: number; s: string; fuente: string }
interface Pagina { n: number; trozos: Trozo[]; cuerpo: number[]; ancho: number; alto: number }
/** Recorte del retrato que aparece en la cabecera de cada ficha, en puntos PDF. */
export interface RecorteRetrato { agente: string; pagina: number; x: number; y: number; an: number; al: number }
export interface Lectura { equipo: Equipo; recortes: RecorteRetrato[]; fichas: number }

// Forma mínima de la API de pdf.js que se usa aquí.
interface DocPdf { numPages: number; getPage(n: number): Promise<any> }

const ALTO_FICHA = 198.4
const CAB_HERIDAS = /^(HERIDAS|HER\.?|WOUNDS)$/
const slug = (s: string) => normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const frase = (s: string) => {
  const t = s.toLocaleLowerCase('es').trim()
  return t.charAt(0).toLocaleUpperCase('es') + t.slice(1)
}
const limpio = (s: string) => s.replace(/[®\u0007\b]/g, '').replace(/\s+/g, ' ').replace(/\s+([.,;:)])/g, '$1').replace(/\(\s+/g, '(').trim()

async function leerPagina(doc: DocPdf, n: number, OPS: Record<string, number>): Promise<Pagina> {
  const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), t = await p.getTextContent()
  const trozos: Trozo[] = t.items.filter((i: any) => i.str?.trim())
    .map((i: any) => ({ x: i.transform[4], y: v.height - i.transform[5], w: i.width, h: i.height, s: i.str, fuente: i.fontName }))
  const cuerpo = trozos.some((i) => CAB_HERIDAS.test(i.s.trim())) ? await iconosCuerpo(p, v.height, OPS) : []
  return { n, trozos, cuerpo, ancho: v.width, alto: v.height }
}

/** Alturas de los iconos de arma de combate: un solo trazo ancho, frente a los tres proyectiles de las de distancia. */
async function iconosCuerpo(p: any, alto: number, OPS: Record<string, number>): Promise<number[]> {
  const { fnArray, argsArray } = await p.getOperatorList()
  let m = [1, 0, 0, 1, 0, 0]
  const pila: number[][] = [], ys: number[] = []
  const por = (a: number[], b: number[]) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
  for (let i = 0; i < fnArray.length; i++) {
    const f = fnArray[i], a = argsArray[i]
    if (f === OPS.save) pila.push(m)
    else if (f === OPS.restore) m = pila.pop() ?? m
    else if (f === OPS.transform) m = por(m, a)
    else if (f === OPS.paintFormXObjectBegin) { pila.push(m); if (a?.[0]) m = por(m, a[0]) }
    else if (f === OPS.paintFormXObjectEnd) m = pila.pop() ?? m
    else if (f === OPS.constructPath && a?.[2]) {
      const [x0, y0, x1, y1] = a[2]
      const X0 = m[0] * x0 + m[4], X1 = m[0] * x1 + m[4], Y0 = alto - (m[3] * y1 + m[5]), Y1 = alto - (m[3] * y0 + m[5])
      const w = Math.abs(X1 - X0), h = Math.abs(Y1 - Y0), x = Math.min(X0, X1)
      if (x > 130 && x < 146 && x + w < 160 && w > 9 && w < 20 && h > 2.5 && h < 9) ys.push((Y0 + Y1) / 2)
    }
  }
  return ys
}

/** Agrupa trozos en líneas por altura y las ordena de arriba abajo. */
function lineas(ts: Trozo[], margen = 2.5): Trozo[][] {
  const ls: Trozo[][] = []
  for (const t of [...ts].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const u = ls[ls.length - 1]
    if (u && Math.abs(u[0].y - t.y) < margen) u.push(t)
    else ls.push([t])
  }
  return ls.map((l) => l.sort((a, b) => a.x - b.x))
}
/** «Pene- tración» → «Penetración» */
const sinGuion = (s: string) => s.replace(/(\p{L})- (\p{Ll})/gu, '$1$2')
const unir = (l: Trozo[]) => limpio(l.map((t) => t.s).join(' '))

/** Si el bloque va a dos columnas, devuelve cada una por separado. */
function columnas(ts: Trozo[]): Trozo[][] {
  const izq = ts.filter((t) => t.x < 292), der = ts.filter((t) => t.x >= 292)
  const inicios = lineas(der).filter((l) => l[0].x < 316).length
  const cruza = izq.filter((t) => t.x + t.w > 302).length
  return inicios >= 2 && cruza <= 1 ? [izq, der] : [ts]
}

function leerBloque(ts: Trozo[]): { habilidades: Habilidad[]; acciones: AccionUnica[] } {
  const habilidades: Habilidad[] = [], acciones: AccionUnica[] = []
  for (const col of columnas(ts)) {
    let destino: { nombre: string; texto: string } | null = null
    for (const l of lineas(col)) {
      const pa = l.find((t) => /^\d\s*(PA|AP)$/.test(t.s.trim()) && t.h > 7.4)
      if (pa) {
        const a: AccionUnica = { nombre: frase(unir(l.filter((t) => t !== pa))), pa: Number(pa.s.trim()[0]), texto: '' }
        acciones.push(a)
        destino = a
        continue
      }
      const texto = unir(l)
      const m = l[0].fuente !== l[l.length - 1].fuente || l.length === 1 ? texto.match(/^\*?\s*([^.:]{2,48}?):\s*(.*)$/) : null
      if (m && l[0].x < col[0].x + 14 && /^[*¡A-ZÁÉÍÓÚÑ]/.test(texto) && !(destino && 'pa' in destino)) {
        destino = { nombre: m[1].trim(), texto: m[2] }
        habilidades.push(destino)
      } else if (destino) destino.texto = sinGuion(limpio(`${destino.texto} ${texto}`))
      else { destino = { nombre: 'Regla', texto }; habilidades.push(destino) }
    }
  }
  return { habilidades, acciones }
}

const PISTAS: [RegExp, Atributo][] = [
  [/lider|sargento|capitan|campeon|alfa|jefe|noble|superior|exarca/, 'mando'], [/medic|sanitari|hospital|curand|biovigil|narthec/, 'medico'],
  [/demolici|bomba|bombard|granader|sapador|dinamit|explosiv|mina/, 'bomba'], [/francotir|tirador de prec|acechador/, 'mira'],
  [/lanzallamas|fusion|flamer|pesad|incener|artill/, 'fuego'], [/reconoc|explorad|rastread|vigia|observ|batid/, 'ojo'],
  [/voco|comunic|vox|transmis|mensaj/, 'voz'], [/icono|estandarte|portaest|abanderad/, 'estandarte'],
  [/psiquic|hechicer|conjur|brujo|vidente|sacerdot|cripto|tecnomant|chaman|magus/, 'arcano'], [/dron|automata|servidor|constructo|escarab|cripta/, 'engranaje'],
  [/escudo|guardian|protector|egida/, 'escudo'], [/bestia|sabueso|garrap|mastin|can|garra|felino/, 'garra'], [/luchador|asalt|espad|duelist|carnic|asesin|rebana|verdug|hoja/, 'hoja'],
]
const CABEZAS: Record<string, Cabeza> = {
  leal: 'casco', fe: 'capucha', forja: 'automata', caos: 'yelmo', plaga: 'mascara', horda: 'bestia', arcano: 'cresta', sombra: 'capucha', necropolis: 'automata', casta: 'casco', estirpe: 'mascara', enjambre: 'enjambre',
}

export async function leerEquipo(doc: DocPdf, OPS: Record<string, number>, catalogo: FichaCatalogo[], archivo = ''): Promise<Lectura> {
  const paginas: Pagina[] = []
  for (let n = 1; n <= doc.numPages; n++) paginas.push(await leerPagina(doc, n, OPS))
  const avisos: string[] = []

  /* ── nombre del equipo ── */
  const comando = paginas.flatMap((p) => p.ancho < 600 ? p.trozos.filter((t) => t.h >= 16.5 && t.h < 19 && t.x < 115 && t.y < 135) : []).filter((t) => !/GU[IÍ]A|FICHAS|MARCADORES/.test(t.s))
  const cabeceras = paginas.flatMap((p) => p.trozos.filter((t) => t.h > 11.5 && t.h < 12.5 && (Math.abs(t.y - 96) < 3 || Math.abs(t.y - 439) < 3))).map((t) => limpio(t.s))
  const frecuente = [...new Set(cabeceras)].sort((a, b) => cabeceras.filter((x) => x === b).length - cabeceras.filter((x) => x === a).length)[0]
  const deComando = limpio(comando.map((t) => t.s).join(' ')).replace(/^(COMANDO|COMANDA)( DE)?\s+/i, '')
  const base = slug(archivo.replace(/\.pdf$/i, ''))
  const palabras = (s: string) => slug(s).split('-').filter((w) => w.length > 2 && !/^(los|las|del|comando|comanda)$/.test(w)).map((w) => w.slice(0, 5))
  // El nombre del archivo oficial identifica el equipo sin dudas; si se ha renombrado, se comparan los títulos.
  const parecido = (f: FichaCatalogo) => {
    if (base && (slug(f.pdf.split('/').pop()!.replace('.pdf', '')).startsWith(base.slice(0, 40)) || base === f.id)) return 10
    const a = new Set(palabras(f.nombre))
    return Math.max(...[frecuente ?? '', deComando].map((t) => { const b = new Set(palabras(t)); return [...a].filter((w) => b.has(w)).length / Math.max(1, a.size, b.size) }))
  }
  const mejor = [...catalogo].sort((x, y) => parecido(y) - parecido(x))[0]
  const ficha = mejor && parecido(mejor) >= 0.5 ? mejor : undefined
  const titulo = deComando || frecuente
  const familia = ficha?.familia ?? 'leal'

  /* ── fichas de agente ── */
  const agentes = new Map<string, Agente>(), recortes: RecorteRetrato[] = []
  let fichas = 0
  for (const p of paginas) for (const cab of p.trozos.filter((t) => CAB_HERIDAS.test(t.s.trim()) && t.x > 425 && t.h > 5 && t.h < 10)) {
    const top = cab.y - 16, dentro = p.trozos.filter((t) => t.y > top && t.y < top + ALTO_FICHA - 4 && t.x > 120 && t.x < 475)
    const cabecera = dentro.filter((t) => t.y < top + 38)
    const nombre = unir(lineas(cabecera.filter((t) => t.h > 9 && t.x < 300 && t.x + t.w < 362), 3).flat())
    const cifras = cabecera.filter((t) => t.x > 350 && t.h > 11).sort((a, b) => a.x - b.x).map((t) => parseInt(t.s)).filter((n) => !Number.isNaN(n))
    if (!nombre || cifras.length < 4) { avisos.push(`Página ${p.n}: no se ha podido leer una ficha`); continue }
    fichas++
    const id = slug(nombre)
    let a = agentes.get(id)
    if (!a) {
      const n = normal(nombre)
      a = {
        id, nombre: frase(nombre), lpa: cifras[0], mov: cifras[1], salv: cifras[2], heridas: cifras[3], peana: 28,
        cabeza: CABEZAS[familia] ?? 'casco', atributo: PISTAS.find(([r]) => r.test(n))?.[1] ?? 'fusil', palabras: [], armas: [], habilidades: [], acciones: [], max: 1,
      }
      agentes.set(id, a)
      recortes.push({ agente: id, pagina: p.n, x: 292, y: top + 2, an: 58, al: 31 })
    }
    // Pie: palabras clave y peana
    const pie = dentro.filter((t) => t.y > top + 181)
    const peana = pie.find((t) => t.x > 440 && /^\d{2,3}$/.test(t.s.trim()))
    if (peana) a.peana = Number(peana.s)
    const claves = unir(pie.filter((t) => t.x < 440 && t.h < 6.8))
    if (claves) a.palabras = [...new Set(claves.split(',').map((s) => frase(limpio(s))).filter(Boolean))]
    if (/^(lider|leader)$/m.test(a.palabras.map(normal).join('\n'))) a.lider = true

    // Armas
    let cuerpo = dentro.filter((t) => t.y >= top + 38 && t.y <= top + 181 && !/CONTIN[UÚ]AN? EN EL REVERSO|CONTINUES? ON/i.test(t.s))
    const tabla = cuerpo.find((t) => /^(NOMBRE|NAME)\b/.test(t.s.trim()) && t.h > 8)
    if (tabla) {
      const ataque = cuerpo.find((t) => t !== tabla && Math.abs(t.y - tabla.y) < 3 && /^AT/.test(t.s))
      const reglasX = (cuerpo.find((t) => Math.abs(t.y - tabla.y) < 3 && /REGLAS|RULES/.test(t.s))?.x ?? 313) - 4
      const ataqueX = (ataque?.x ?? 252) - 6
      const filas = lineas(cuerpo.filter((t) => t.y > tabla.y + 3))
      const inicio = filas.filter((l) => l.some((t) => t.x >= ataqueX && t.x < ataqueX + 20 && /^\d+$/.test(t.s.trim())) && l.some((t) => /^\d+\s*\/\s*\d+$/.test(t.s.trim())))
      let fin = tabla.y + 3
      inicio.forEach((l, i) => {
        const y = l[0].y, sig = inicio[i + 1]?.[0].y ?? Infinity
        const reglas: string[] = [], partes: string[] = []
        for (const f of filas) {
          if (f[0].y < y - 7 || f[0].y >= sig - 2 || f[0].y > y + 30) continue
          const suyas = f.filter((t) => t.x >= reglasX), nom = f.filter((t) => t.x < ataqueX && t.x > 150)
          const esta = f === l
          // Una línea sigue a la fila si solo ocupa la columna de reglas o la de nombre.
          if (!esta && (f.some((t) => t.x < 150 || (t.x >= ataqueX && t.x < reglasX)) || f[0].y - fin > 13 && f[0].y > y)) break
          if (suyas.length) reglas.push(unir(suyas))
          if (nom.length && (esta || f[0].y < y + 12)) partes.push(unir(nom))
          fin = Math.max(fin, f[0].y)
        }
        const [ataques, impactar] = [l.find((t) => t.x >= ataqueX && /^\d+$/.test(t.s.trim()))!, l.find((t) => /^\d\+$/.test(t.s.trim()))]
        const dano = l.find((t) => /^\d+\s*\/\s*\d+$/.test(t.s.trim()))!.s.split('/').map(Number) as [number, number]
        const nombreArma = sinGuion(limpio(partes.join(' ')))
        if (!nombreArma || !impactar) return
        const textos = sinGuion(limpio(reglas.join(' '))).split(/,\s*(?![^(]*\))/).map(limpio).filter((s) => s && s !== '-')
        const arma: Arma = {
          id: slug(nombreArma), nombre: nombreArma, ataques: Number(ataques.s), impactar: parseInt(impactar.s), dano, reglas: textos,
          tipo: p.cuerpo.some((yy) => Math.abs(yy - (y - 2.5)) < 5) && !textos.some((r) => /^(alcance|range)/i.test(r)) ? 'cuerpo' : 'distancia',
        }
        if (!a!.armas.some((w) => w.id === arma.id)) a!.armas.push(arma)
      })
      cuerpo = cuerpo.filter((t) => t.y > fin + 3)
    }
    const b = leerBloque(cuerpo.filter((t) => t.s.trim() !== '-'))
    for (const h of b.habilidades) if (h.texto && !a.habilidades.some((x) => x.nombre === h.nombre)) a.habilidades.push(h)
    for (const c of b.acciones) if (!a.acciones.some((x) => x.nombre === c.nombre)) a.acciones.push(c)
  }

  /* ── cartas de reglas, ardides y equipo ── */
  const reglas: Habilidad[] = [], ardides: Ardid[] = [], equipo: EquipoObjeto[] = []
  let seleccion = ''
  for (const p of paginas) {
    if (p.ancho > 600) continue
    for (const x0 of [99, 297.6]) for (const y0 of [82, 425]) {
      const c = p.trozos.filter((t) => t.x >= x0 && t.x < x0 + 198 && t.y > y0 && t.y < y0 + 338)
      if (c.some((t) => CAB_HERIDAS.test(t.s.trim()) && t.x > 425)) continue
      const tipo = c.find((t) => t.h > 19 && t.h < 21)
      if (!tipo) {
        if (c.some((t) => /^(AGENTES|OPERATIVES|ARQUETIPOS|ARCHETYPES)/.test(t.s.trim())) || (seleccion && !c.some((t) => t.h > 12.5) && c.some((t) => /comando|kill team|agente/i.test(t.s)))) seleccion += ' ' + lineas(c).map(unir).join('\n')
        continue
      }
      const resto = c.filter((t) => t.y > tipo.y + 6)
      const titulos = resto.filter((t) => t.h >= 11.5 && t.h < 16 && t.y < tipo.y + 70 && !/^(NOMBRE|NAME|ATA?Q|IMP|DAÑO|DMG|\d+PA)/.test(t.s.trim()))
      const nombre = frase(unir(lineas(titulos, 3).flat()))
      if (!nombre) continue
      const cuerpoCarta = resto.filter((t) => !titulos.includes(t))
      // El párrafo de ambientación usa un cuerpo de letra mayor (9 pt) y no hace falta para jugar.
      const util = cuerpoCarta.filter((t) => !(t.h > 8.8 && t.h < 9.3))
      const texto = sinGuion(lineas(util).map(unir).join(' '))
      const clase = normal(tipo.s)
      if (/estrateg|strateg/.test(clase)) ardides.push({ id: slug(nombre), nombre, fase: 'estrategia', pm: 1, texto })
      else if (/tiroteo|firefight/.test(clase)) ardides.push({ id: slug(nombre), nombre, fase: 'tiroteo', pm: 1, texto })
      else if (/equipo|equipment/.test(clase)) {
        const o: EquipoObjeto = { id: slug(nombre), nombre, texto }
        const arma = leerArmaCarta(util)
        if (arma) o.armas = [arma]
        equipo.push(o)
      } else reglas.push({ nombre, texto })
    }
  }

  /* ── composición: orientativa, porque cada equipo la redacta de un modo ── */
  const s = normal(seleccion)
  const lideres = [...agentes.values()].filter((a) => a.lider).length
  let total = 0
  for (const m of s.matchAll(/(?:^|\s)(\d{1,2}) agentes?\s/g)) { const n = Number(m[1]); if (n <= 14) total += n }
  if (total > 20 || total < 3) total = 0
  const arquetipos = (seleccion.match(/ARQUETIPOS:?\s*([^\n]+(?:\n[A-ZÁÉÍÓÚ ,]+(?=\n))?)/)?.[1] ?? '').split(/,|\n/).map((t) => frase(limpio(t))).filter((t) => t && !/^agentes$/i.test(t))
  const exentos = [...s.matchAll(/(?:salvo|excepto)(?: los)? agentes? ([^,.]+)/g)].map((m) => m[1])
  for (const a of agentes.values()) if (exentos.some((e) => e.includes(normal(a.nombre).split(' ')[0]))) a.max = 10
  if (!total) avisos.push('No se ha podido deducir el número de agentes: comprueba la selección de comando.')
  if (!lideres) avisos.push('No se ha encontrado un líder en las palabras clave.')
  if (!agentes.size) avisos.push('No se han encontrado fichas de agente. ¿Es un PDF de reglas de equipo?')

  const nombre = ficha?.nombre ?? frase(titulo || archivo.replace(/\.pdf$/i, ''))
  return {
    fichas, recortes,
    equipo: {
      id: ficha?.id ?? slug(nombre), nombre, familia, emblema: ficha?.emblema ?? 'torre', arquetipos, actualizado: ficha?.actualizado ?? '', origen: 'importado',
      composicion: { total, lideres: lideres ? 1 : 0, notas: seleccion ? lineasSeleccion(seleccion) : [] },
      reglas: unicos(reglas), agentes: [...agentes.values()], ardides: unicos(ardides), equipo: unicos(equipo), avisos,
    },
  }
}

const unicos = <T extends { nombre: string }>(xs: T[]) => [...new Map(xs.map((x) => [x.nombre, x])).values()]
const lineasSeleccion = (s: string) => {
  const r: string[] = []
  for (const l of s.split('\n').map(limpio)) {
    if (!l || /^(AGENTES|ARQUETIPOS|COMANDO|CONTIN)/.test(l)) continue
    if (/^[↘•\d]|^(Salvo|Tu comando|No puedes|Algunas)/.test(l) || !r.length) r.push(l.replace(/^[↘•]\s*/, ''))
    else r[r.length - 1] += ' ' + l
  }
  return r.map(limpio)
}

function leerArmaCarta(ts: Trozo[]): Arma | undefined {
  const ls = lineas(ts), i = ls.findIndex((l) => l.some((t) => /^\d+\s*\/\s*\d+$/.test(t.s.trim())) && l.some((t) => /^\d\+$/.test(t.s.trim())))
  if (i < 0) return
  const l = ls[i], dano = l.find((t) => /\//.test(t.s))!.s.split('/').map(Number) as [number, number]
  const nums = l.filter((t) => /^\d+$/.test(t.s.trim()))
  const nombre = unir(l.filter((t) => !/^[\d+/ ]+$/.test(t.s)))
  if (!nombre || !nums.length) return
  const j = ls.findIndex((x, k) => k > i && x.some((t) => /REGLAS DE ARMA|WEAPON RULES/.test(t.s)))
  const reglas = j > 0 ? limpio(ls.slice(j + 1, j + 4).map(unir).join(' ')).split(/,\s*/).filter((r) => r && r !== '-' && r.length < 40) : []
  return { id: slug(nombre), nombre, tipo: reglas.some((r) => /^alcance/i.test(r)) ? 'distancia' : 'cuerpo', ataques: Number(nums[0].s), impactar: parseInt(l.find((t) => /^\d\+$/.test(t.s.trim()))!.s), dano, reglas }
}
