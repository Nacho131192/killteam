/**
 * Une lo que se lee de un PDF (cifras y nombres) con la ficha curada a mano de `herramientas/equipos/<id>.json`
 * (composición, opciones de armas y reglas resumidas con palabras propias), y comprueba que todo cuadre.
 */
import { revisarUsos } from './revisar-usos'
import type { AccionUnica, Agente, Ardid, Arma, Composicion, Equipo, EquipoObjeto, Habilidad, OpcionArmas, Reserva } from '../src/tipos'
import { comandoIA } from '../src/ia/decidir'
import { semillado } from '../src/motor/azar'
import { revisarEquipo } from '../src/motor/diagnostico'
import { efectosDe, listaSugerida, validarLista } from '../src/motor/partida'
import { preajustes } from '../src/motor/preajustes'
import { interpretarReglas, normal } from '../src/motor/reglasArma'

export interface AgenteCurado {
  nombre?: string; lider?: boolean; min?: number; max?: number; plazas?: number; transforma?: boolean; requiere?: string; desarmado?: boolean; peana?: number; cabeza?: Agente['cabeza']; atributo?: Agente['atributo']
  prescindible?: boolean
  opciones?: OpcionArmas[]; habilidades?: Habilidad[]; acciones?: AccionUnica[]
  /** Solo si el PDF se ha leído mal. Hay que explicarlo en `correcciones` */
  atributos?: Partial<Pick<Agente, 'lpa' | 'mov' | 'salv' | 'heridas'>>; armas?: Arma[]
}
export interface Curado {
  id: string; arquetipos?: string[]; composicion: Composicion; reglas: Habilidad[]; gambitos?: Equipo['gambitos']; reserva?: Reserva; fichas?: Equipo['fichas']; marcas?: Equipo['marcas']; contadores?: Equipo['contadores']
  agentes: Record<string, AgenteCurado>; ardides: Ardid[]; equipo: EquipoObjeto[]
  /** Fichas que faltan en el PDF y salen de otra edición oficial. Hay que explicarlo en `correcciones` */
  extra?: Agente[]
  /** Fichas del PDF que no son agentes de verdad */
  omitir?: string[]
  /** Qué se ha cambiado respecto a las cifras leídas y por qué */
  correcciones?: string[]
  dudas?: string[]
}
export const slug = (s: string) => normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const sinNota = (s: string) => s.replace(/[*¹²³]+/g, '').trim()

export function curar(base: Equipo, c: Curado): Equipo {
  const agentes = base.agentes.filter((a) => !c.omitir?.includes(a.id)).map((a): Agente => {
    const k = c.agentes[a.id] ?? {}, armas = (k.armas ?? a.armas).map((w) => ({ ...w, nombre: sinNota(w.nombre), reglas: w.reglas.map(sinNota) }))
    return { ...a, ...k.atributos, nombre: k.nombre ?? a.nombre, peana: k.peana ?? a.peana, cabeza: k.cabeza ?? a.cabeza, atributo: k.atributo ?? a.atributo, lider: k.lider ? true : undefined, max: k.max ?? 1, min: k.min, plazas: k.plazas, transforma: k.transforma, prescindible: k.prescindible, requiere: k.requiere, desarmado: k.desarmado, armas, opciones: k.opciones?.length ? k.opciones : undefined, habilidades: k.habilidades ?? [], acciones: k.acciones ?? [], cupo: undefined }
  })
  agentes.push(...(c.extra ?? []))
  // El líder abre la lista y el resto sigue el orden de la ficha curada.
  const orden = Object.keys(c.agentes), pos = (a: Agente) => (a.lider ? -100 : 0) + (orden.indexOf(a.id) + 1 || 99)
  agentes.sort((a, b) => pos(a) - pos(b))
  return JSON.parse(JSON.stringify({ schemaVersion: 1, id: base.id, nombre: base.nombre, familia: base.familia, emblema: base.emblema, origen: 'integrado', actualizado: base.actualizado, arquetipos: c.arquetipos ?? base.arquetipos, composicion: c.composicion, reglas: c.reglas, gambitos: c.gambitos, reserva: c.reserva, fichas: c.fichas, marcas: c.marcas, contadores: c.contadores, agentes, ardides: c.ardides, equipo: c.equipo }))
}

const palabras = (s: string) => normal(s).replace(/[^a-z0-9ñ+"]+/g, ' ').trim().split(' ')
/** Tramos seguidos iguales al original. Los nombres propios del juego se repiten a la fuerza, así que se admiten hasta ocho palabras. */
function copiado(texto: string, fuente: Set<string>, n = 9): string | null { const p = palabras(texto); for (let i = 0; i + n <= p.length; i++) { const t = p.slice(i, i + n).join(' '); if (fuente.has(t)) return t } return null }
const tramos = (s: string, n = 9) => { const p = palabras(s), r = new Set<string>(); for (let i = 0; i + n <= p.length; i++) r.add(p.slice(i, i + n).join(' ')); return r }
const cifras = (s: string) => new Set((normal(s).match(/\d*d\d+(?:\+\d+)?|\d+"|\d+\+|\b\d+ ?(?:pa|pm)\b/g) ?? []).map((x) => x.replace(' ', '')))

export interface Informe { errores: string[]; avisos: string[] }
export function comprobar(base: Equipo, c: Curado, crudo: string): Informe {
  const errores: string[] = [], avisos: string[] = [], mal = (x: string) => errores.push(x), ojo = (x: string) => avisos.push(x), e = curar(base, c)
  if (c.id !== base.id) mal(`id ${c.id}: el PDF es ${base.id}`)
  for (const id of Object.keys(c.agentes)) if (!base.agentes.some((a) => a.id === id)) mal(`agente «${id}» no existe en el PDF`)
  if (c.extra?.length && !c.correcciones?.length) mal('hay fichas de otra edición y no se explica en «correcciones»')
  for (const a of c.extra ?? []) if (base.agentes.some((b) => b.id === a.id)) mal(`${a.id}: ya viene en el PDF; quítalo de «extra»`)
  for (const a of base.agentes) if (!c.agentes[a.id] && !c.omitir?.includes(a.id)) mal(`falta curar al agente «${a.id}»`)
  if (e.agentes.filter((a) => a.lider).length < c.composicion.lideres) mal('hay menos fichas de líder que líderes pide la composición')
  for (const a of e.agentes) if (a.requiere && !e.agentes.some((x) => x.id === a.requiere)) mal(`${a.id}: requiere «${a.requiere}», que no existe`)
  for (const a of e.agentes) if (!a.armas.length !== !!a.desarmado) mal(a.desarmado ? `${a.id}: dice que va desarmado y tiene armas` : `${a.id}: no se ha leído ninguna arma. Si la ficha del PDF las trae, ponlas en «armas» y explícalo en «correcciones»; si de verdad no tiene, «desarmado»: true`)
  if (e.reserva) { const r = e.reserva; if (!r.nombre || !(r.enMesa >= 0) || !(r.pa >= 0) || !['zona', 'borde'].includes(r.entrada)) mal('reserva: faltan nombre, enMesa, pa o entrada'); for (const x of r.de ?? []) if (!e.agentes.some((a) => a.id === x)) mal(`reserva.de: «${x}» no existe`) }
  /* armas y opciones */
  const cb = new Map(base.agentes.map((a) => [a.id, a]))
  for (const a of e.agentes) {
    const ids = a.armas.map((w) => w.id)
    for (const o of a.opciones ?? []) for (const w of o.armas) if (!ids.includes(w)) mal(`${a.id}, opción ${o.id}: el arma «${w}» no existe. Hay: ${ids.join(', ')}`)
    if (a.opciones) { const usadas = new Set(a.opciones.flatMap((o) => o.armas)), sueltas = ids.filter((x) => !usadas.has(x)); if (sueltas.length) mal(`${a.id}: con opciones, estas armas no están en ninguna y nadie podría usarlas: ${sueltas.join(', ')}`); if (new Set(a.opciones.map((o) => o.id)).size !== a.opciones.length) mal(`${a.id}: opciones con id repetido`) }
    else { const familias = new Set(a.armas.map((w) => w.nombre.replace(/ \(.*\)$/, ''))); if (familias.size > 3) ojo(`${a.id}: ${familias.size} armas sin opciones (${[...familias].join(', ')}). ¿De verdad las lleva todas?`) }
    const b = cb.get(a.id)
    if (b && ((['lpa', 'mov', 'salv', 'heridas'] as const).some((k) => a[k] !== b[k]) || c.agentes[a.id]?.armas)) if (!c.correcciones?.length) mal(`${a.id}: cambia cifras del PDF y no lo explica en «correcciones»`)
  }
  const CABEZAS = ['casco', 'mascara', 'yelmo', 'capucha', 'bestia', 'cresta', 'automata', 'enjambre'], OFICIOS = ['mando', 'medico', 'bomba', 'mira', 'fuego', 'ojo', 'voz', 'estandarte', 'hoja', 'arcano', 'escudo', 'garra', 'engranaje', 'fusil']
  for (const a of e.agentes) { if (!CABEZAS.includes(a.cabeza)) mal(`${a.id}: cabeza «${a.cabeza}» no existe`); if (!OFICIOS.includes(a.atributo)) mal(`${a.id}: atributo «${a.atributo}» no existe`) }
  /* textos */
  const fuente = tramos(crudo.replace(/ ¦ /g, ' ')), limpia = tramos([...base.reglas, ...base.ardides, ...base.equipo, ...base.agentes.flatMap((a) => [...a.habilidades, ...a.acciones])].map((x) => x.texto).join(' . '))
  const mayus = normal(crudo).replace(/[^a-z0-9ñ]+/g, ' ')
  const texto = (donde: string, x: { nombre: string; texto: string }) => {
    if (!x.nombre?.trim()) mal(`${donde}: sin nombre`)
    if (!x.texto || x.texto.length < 12) mal(`${donde}, ${x.nombre}: sin texto`)
    if (x.texto?.length > 520) mal(`${donde}, ${x.nombre}: ${x.texto.length} caracteres; resume más (máximo 520)`)
    const t = copiado(x.texto ?? '', fuente) ?? copiado(x.texto ?? '', limpia)
    if (t) mal(`${donde}, ${x.nombre}: copia del original «${t}»; dilo con otras palabras`)
    if (!mayus.includes(normal(x.nombre).replace(/ \(.*\)$/, '').replace(/[^a-z0-9ñ]+/g, ' ').trim())) ojo(`${donde}: el nombre «${x.nombre}» no aparece tal cual en el PDF`)
  }
  for (const x of e.reglas) texto('regla', x)
  for (const x of e.ardides) { texto('ardid', x); if (x.id !== slug(x.nombre)) mal(`ardid ${x.nombre}: id debe ser ${slug(x.nombre)}`); if (!['estrategia', 'tiroteo'].includes(x.fase)) mal(`ardid ${x.nombre}: fase`); if (!(x.pm >= 0 && x.pm <= 3)) mal(`ardid ${x.nombre}: pm`) }
  for (const x of e.equipo) { texto('equipo', x); if (x.id !== slug(x.nombre)) mal(`equipo ${x.nombre}: id debe ser ${slug(x.nombre)}`) }
  for (const x of e.gambitos?.opciones ?? []) { texto('gambito', x); if (!x.id) mal(`gambito ${x.nombre}: sin id`) }
  for (const a of e.agentes) for (const x of [...a.habilidades, ...a.acciones]) texto(a.id, x)
  for (const a of e.agentes) for (const x of a.acciones) if (!(x.pa >= 0 && x.pa <= 3)) mal(`${a.id}, ${x.nombre}: PA ${x.pa}`)
  /* cobertura: nada de lo que el importador reconoció por su nombre puede faltar */
  const todo = [...e.reglas, ...e.ardides, ...e.equipo, ...(e.gambitos?.opciones ?? []), ...e.agentes.flatMap((a) => [...a.habilidades, ...a.acciones]), ...(e.gambitos ? [{ nombre: e.gambitos.nombre, texto: '' }] : [])], hay = new Set(todo.map((x) => slug(x.nombre)))
  for (const [t, xs] of [['regla', base.reglas], ['ardid', base.ardides], ['equipo', base.equipo], ['habilidad', base.agentes.flatMap((a) => a.habilidades)], ['acción', base.agentes.flatMap((a) => a.acciones)]] as const) for (const x of xs) if (x.nombre && x.nombre !== 'Regla' && !hay.has(slug(x.nombre))) ojo(`${t} del PDF sin curar: «${x.nombre}»`)
  for (const f of ['estrategia', 'tiroteo'] as const) { const n = e.ardides.filter((a) => a.fase === f).length; if (n !== 4) ojo(`hay ${n} ardides de ${f} y lo habitual son 4`) }
  if (e.equipo.length !== 4) ojo(`hay ${e.equipo.length} objetos de equipo y lo habitual son 4`)
  /* cifras que están en el original y no en el resumen */
  const fuentes = new Map([...base.reglas, ...base.ardides, ...base.equipo, ...base.agentes.flatMap((a) => [...a.habilidades, ...a.acciones])].map((x) => [slug(x.nombre), x.texto]))
  for (const x of todo) { const o = fuentes.get(slug(x.nombre)); if (!o || !x.texto) continue; const mias = cifras(x.texto), faltan = [...cifras(o)].filter((n) => !mias.has(n)); if (faltan.length) ojo(`${x.nombre}: el original menciona ${faltan.join(', ')} y el resumen no`) }
  /* efectos automáticos */
  const armas = [...e.agentes.flatMap((a) => a.armas), ...e.equipo.flatMap((o) => o.armas ?? [])]
  for (const x of todo as (Habilidad & { nombre: string })[]) for (const f of efectosDe(x)) {
    if (!['disparar', 'combatir', 'defender'].includes(f.en)) mal(`${x.nombre}: efecto.en «${f.en}»`)
    if (f.arma) { try { const r = new RegExp(f.arma, 'i'); if (!armas.some((w) => r.test(w.nombre) || r.test(normal(w.nombre)) || (f.arma!.includes('\\[') && r.test(normal(`${w.nombre} [${w.reglas.join(', ')}]`))))) mal(`${x.nombre}: efecto.arma no encuentra ningún arma`) } catch { mal(`${x.nombre}: efecto.arma no es una expresión válida`) } }
    if (f.reglas) { const o = interpretarReglas(f.reglas).otras; if (o.length) mal(`${x.nombre}: el motor no entiende ${o.join(', ')}`) }
    if (!Object.keys(f).some((k) => !['en', 'arma', 'tipo', 'condicion', 'si', 'tope', 'umbral', 'cada', 'minimo', 'aguanteCrit', 'topeImpactar'].includes(k))) mal(`${x.nombre}: efecto vacío`)
  }
  /* segunda acción, reacción y claves */
  const reglasHab = [...e.reglas, ...e.agentes.flatMap((a) => a.habilidades)], etiqueta = (w: Arma) => normal(`${w.nombre} [${w.reglas.join(', ')}]`), claves = new Set(e.agentes.flatMap((a) => a.palabras.map(normal)))
  for (const m of revisarUsos(e)) mal(m)
  for (const x of reglasHab) {
    for (const [k, v] of Object.entries(x.doble?.disparar ?? {})) if (typeof v === 'string') { try { const r = new RegExp(v); if (!armas.some((w) => w.tipo === 'distancia' && r.test(etiqueta(w)))) mal(`${x.nombre}: doble.disparar.${k} no encuentra ningún arma a distancia (va sin tildes y en minúsculas)`) } catch { mal(`${x.nombre}: doble.disparar.${k} no es una expresión válida`) } }
    for (const k of x.claves ?? []) if (!claves.has(normal(k.replace(/^!/, '')))) mal(`${x.nombre}: ninguna ficha tiene la clave «${k}»`)
  }
  const original = [...base.reglas, ...base.agentes.flatMap((a) => a.habilidades)]
  if (original.some((x) => /dos acciones (libres )?de (disparar|combatir)/i.test(x.texto)) && !reglasHab.some((x) => x.doble)) ojo('el PDF habla de dos acciones de Disparar o Combatir y ninguna regla lleva «doble»')
  if (original.some((x) => /reaccionar sin importar/i.test(x.texto)) && !reglasHab.some((x) => x.reacciona)) ojo('el PDF deja reaccionar con cualquier orden y ninguna regla lleva «reacciona»')
  /* comandos legales de todas las formas en que la app los arma */
  const legal = (n: string, l: { agentes: Parameters<typeof validarLista>[1]; objetos: string[] }) => { const f = validarLista(e, l.agentes, l.objetos); if (f.length) mal(`lista ${n}: ${f.join('; ')}`) }
  legal('sugerida', { agentes: listaSugerida(e), objetos: [] })
  for (const x of preajustes(e)) legal(x.nombre, x)
  for (let s = 0; s < 40; s++) legal(`de la IA ${s}`, comandoIA(e, 'elite', semillado(s * 97 + 5)))
  for (const h of revisarEquipo(e)) if (h.gravedad === 'grave') mal(`revisión: ${h.donde}: ${h.que}`)
  if (!c.composicion.notas.length) mal('composicion.notas vacío: explica en una o dos frases cómo se arma')
  for (const d of c.dudas ?? []) ojo(`duda anotada: ${d}`)
  return { errores: [...new Set(errores)], avisos: [...new Set(avisos)] }
}
