/** Verificador de datos: señala lo que falta o no cuadra en un equipo, sin impedir nunca jugar con él. */
import type { Agente, Arma, Equipo } from '../tipos'
import { listaSugerida, validarLista } from './partida'
import { interpretarReglas, normal } from './reglasArma'

export type Gravedad = 'grave' | 'aviso' | 'nota'
export type Asunto = 'retratos' | 'armas' | 'fichas' | 'ardides' | 'comando' | 'pdf'
export interface Hallazgo { gravedad: Gravedad; asunto: Asunto; donde: string; que: string; /** Qué hace la app mientras tanto */ entretanto?: string; agente?: string }
export const ASUNTOS: Record<Asunto, string> = { retratos: 'Retratos', armas: 'Armas, alcances y plantillas', fichas: 'Fichas de agente', ardides: 'Ardides y equipo', comando: 'Composición del comando', pdf: 'Diferencias con el PDF' }
const PEANAS = [25, 28, 28.5, 30, 32, 35, 40, 50, 60, 65, 75, 80, 90, 100], entre = (n: unknown, a: number, b: number) => typeof n === 'number' && Number.isFinite(n) && n >= a && n <= b

/** Una regla con medida (Alcance, Área, Ráfaga) sin número se quedaría sin plantilla fiable. */
export function revisarArma(w: Arma, donde: string): Hallazgo[] {
  const xs: Hallazgo[] = [], mal = (gravedad: Gravedad, que: string, entretanto?: string) => xs.push({ gravedad, asunto: 'armas', donde: `${donde}, ${w.nombre || 'arma sin nombre'}`, que, entretanto })
  if (!w.nombre?.trim()) mal('grave', 'No tiene nombre.')
  if (!entre(w.ataques, 1, 12)) mal('grave', `Ataques imposibles: ${w.ataques}.`)
  if (!entre(w.impactar, 2, 6)) mal('grave', `Impactar imposible: ${w.impactar}+.`)
  if (!Array.isArray(w.dano) || !entre(w.dano[0], 0, 20) || !entre(w.dano[1], 0, 20)) mal('grave', 'Le falta el daño normal o el crítico.')
  for (const crudo of w.reglas ?? []) {
    const t = normal(crudo), m = t.match(/^(alcance|area|rafaga|range|blast|torrent)\b/)
    if (!m) continue
    const n = Number(t.match(/\d+/)?.[0]), alcance = /^(alcance|range)$/.test(m[1])
    if (!Number.isFinite(n)) mal('grave', `«${crudo}» no lleva medida, así que no tiene ${alcance ? 'alcance' : 'plantilla'} válida.`, `Se usa 1" hasta que lo corrijas.`)
    else if (!entre(n, alcance ? 1 : 0, alcance ? 24 : 6)) mal('aviso', `«${crudo}» tiene una medida poco habitual.`)
  }
  const r = interpretarReglas(w.reglas ?? [])
  if (w.tipo === 'cuerpo' && (r.alcance || r.area || r.rafaga)) mal('aviso', 'Es de cuerpo a cuerpo, pero tiene alcance o plantilla.')
  if (r.area && r.rafaga) mal('aviso', 'Mezcla Área y Ráfaga.', 'Se resuelve como Área.')
  for (const o of r.otras) mal('nota', `La app no automatiza «${o}».`, 'Aparece como recordatorio al atacar.')
  return xs
}
function revisarAgente(a: Agente, retrato: (agente: string) => boolean): Hallazgo[] {
  const xs: Hallazgo[] = [], pon = (gravedad: Gravedad, que: string, entretanto?: string, asunto: Asunto = 'fichas') => xs.push({ gravedad, asunto, donde: a.nombre || a.id, que, entretanto, agente: a.id })
  if (!retrato(a.id)) pon('nota', 'No tiene retrato propio.', 'Se muestra su busto dibujado.', 'retratos')
  if (!a.nombre?.trim()) pon('grave', 'No tiene nombre.')
  for (const [k, n, min, max] of [['LPA', a.lpa, 1, 4], ['Movimiento', a.mov, 0, 12], ['Salvación', a.salv, 2, 6], ['Heridas', a.heridas, 1, 40]] as const) if (!entre(n, min, max)) pon('grave', `${k} no válido: ${n ?? 'vacío'}.`)
  if (!entre(a.peana, 20, 130)) pon('grave', 'Le falta el tamaño de peana.', 'Las distancias pueden fallar.')
  else if (!PEANAS.includes(a.peana)) pon('aviso', `Peana de ${a.peana} mm: no es una medida habitual.`)
  if (a.mov === 0) pon('aviso', 'Movimiento 0: no puede moverse.')
  if (!a.armas?.length) pon(a.desarmado ? 'nota' : 'grave', a.desarmado ? 'Su ficha oficial no trae armas.' : 'No tiene armas.', 'Puede mover y controlar objetivos, pero no atacar.')
  else if (!a.armas.some((w) => w.tipo === 'cuerpo')) pon('aviso', 'No tiene arma de cuerpo a cuerpo.', 'No puede combatir ni contraatacar.')
  const ids = a.armas.map((w) => w.id), rep = ids.find((x, i) => ids.indexOf(x) !== i)
  if (rep) pon('grave', `Dos armas comparten el identificador «${rep}».`)
  for (const o of a.opciones ?? []) { const no = o.armas.filter((x) => !ids.includes(x)); if (no.length) pon('grave', `La opción «${o.nombre}» pide armas que no están en su ficha.`) }
  for (const h of a.habilidades ?? []) if (!h.texto?.trim()) pon('aviso', `La habilidad «${h.nombre}» no tiene texto.`)
  for (const c of a.acciones ?? []) { if (!c.texto?.trim()) pon('aviso', `La acción «${c.nombre}» no tiene texto.`); if (!entre(c.pa, 0, 4)) pon('grave', `La acción «${c.nombre}» no indica sus PA.`) }
  if (!a.palabras?.length) pon('nota', 'No tiene palabras clave.')
  for (const w of a.armas ?? []) xs.push(...revisarArma(w, a.nombre).map((x) => ({ ...x, agente: a.id })))
  return xs
}
/** Revisión completa. `retrato` dice si hay imagen propia de ese agente en el dispositivo. */
export function revisarEquipo(e: Equipo, retrato: (agente: string) => boolean = () => true): Hallazgo[] {
  const xs = e.agentes.flatMap((a) => revisarAgente(a, retrato)), pon = (gravedad: Gravedad, asunto: Asunto, donde: string, que: string, entretanto?: string) => xs.push({ gravedad, asunto, donde, que, entretanto })
  const ids = e.agentes.map((a) => a.id)
  for (const x of new Set(ids.filter((v, i) => ids.indexOf(v) !== i))) pon('grave', 'fichas', x, 'Hay dos agentes con el mismo identificador.')
  if (!e.agentes.some((a) => a.lider)) pon('aviso', 'comando', 'Comando', 'Ningún agente está marcado como líder.', 'La app no exige líder.')
  if (!e.composicion.total) pon('aviso', 'comando', 'Comando', 'No consta cuántos agentes lleva.', 'La app no comprueba el tamaño; puedes indicarlo en «Ajustar comando».')
  const sugerida = listaSugerida(e), fallos = validarLista(e, sugerida, [])
  if (!sugerida.length || fallos.length) pon('grave', 'comando', 'Comando', `No se puede formar un comando legal${fallos.length ? `: ${fallos[0]}` : '.'}`, 'La IA no puede dirigir este equipo.')
  for (const [f, n] of [['estrategia', 'estrategia'], ['tiroteo', 'tiroteo']] as const) { const k = e.ardides.filter((a) => a.fase === f).length; if (k < 4) pon(k ? 'aviso' : 'grave', 'ardides', `Ardides de ${n}`, `Hay ${k} y lo habitual son 4.`) }
  for (const a of e.ardides) { if (!a.texto?.trim()) pon('aviso', 'ardides', a.nombre, 'El ardid no tiene texto.'); if (!entre(a.pm, 0, 3)) pon('grave', 'ardides', a.nombre, 'No consta su coste en PM.') }
  if (e.equipo.length < 4) pon('aviso', 'ardides', 'Equipo propio', `Hay ${e.equipo.length} objetos y lo habitual son 4.`)
  for (const o of e.equipo) { if (!o.texto?.trim()) pon('aviso', 'ardides', o.nombre, 'El objeto no tiene texto.'); for (const w of o.armas ?? []) xs.push(...revisarArma(w, o.nombre)) }
  if (!e.reglas.length) pon('aviso', 'fichas', 'Reglas del equipo', 'No hay ninguna regla propia.')
  if (e.arquetipos.length < 1) pon('nota', 'comando', 'Arquetipos', 'No constan.')
  // Las automatizaciones por nombre de arma tienen que encontrar al menos un arma.
  const armas = [...e.agentes.flatMap((a) => a.armas), ...e.equipo.flatMap((o) => o.armas ?? [])]
  for (const x of [...e.ardides, ...e.equipo, ...(e.gambitos?.opciones ?? []), ...e.reglas, ...e.agentes.flatMap((a) => a.habilidades)]) {
    const f = x.efecto?.arma
    if (!f) continue
    let si = false
    try { const r = new RegExp(f, 'i'); si = armas.some((w) => r.test(w.nombre) || r.test(normal(w.nombre))) } catch { /* expresión rota */ }
    if (!si) pon('aviso', 'armas', x.nombre, 'Su automatización no encuentra ningún arma a la que aplicarse.')
  }
  for (const a of e.avisos ?? []) pon('aviso', 'pdf', 'Importación', a)
  return xs.sort((a, b) => ORDEN[a.gravedad] - ORDEN[b.gravedad])
}
const ORDEN: Record<Gravedad, number> = { grave: 0, aviso: 1, nota: 2 }

const llano = (s: string) => normal(s).replace(/[^a-z0-9]+/g, ' ').trim()
/** Compara cifra a cifra el equipo que usa la app con lo que se lee en su PDF. */
/** Cifras del manual físico, que mandan sobre el PDF. Ver docs/REGLAS.md. */
const DEL_MANUAL = new Set(['capitan-marine-espacial/pistola-de-plasma-normal', 'capitan-marine-espacial/pistola-de-plasma-sobrecarga', 'sargento-intercesor/rifle-bolter', 'campeon/pistola-de-plasma-normal', 'campeon/espada-de-plaga'])

export function compararConPdf(e: Equipo, pdf: Equipo): Hallazgo[] {
  const xs: Hallazgo[] = [], pon = (gravedad: Gravedad, donde: string, que: string, agente?: string) => xs.push({ gravedad, asunto: 'pdf', donde, que, agente })
  if (e.id !== pdf.id) { pon('grave', pdf.nombre, `Ese PDF es de otro equipo, no de ${e.nombre}.`); return xs }
  const clave = (a: Agente) => llano(a.nombre)
  for (const b of pdf.agentes) {
    const a = e.agentes.find((x) => clave(x) === clave(b)) ?? e.agentes.find((x) => clave(b).endsWith(clave(x)) || clave(x).endsWith(clave(b)))
    if (!a) { pon('aviso', b.nombre, 'Está en el PDF, pero no en la app.'); continue }
    for (const [k, x, y] of [['LPA', a.lpa, b.lpa], ['Movimiento', a.mov, b.mov], ['Salvación', a.salv, b.salv], ['Heridas', a.heridas, b.heridas]] as const) if (x !== y) pon('grave', a.nombre, `${k}: la app dice ${x} y el PDF ${y}.`, a.id)
    for (const w of b.armas) {
      const v = a.armas.find((q) => llano(q.nombre) === llano(w.nombre) && q.tipo === w.tipo)
      if (!v) { pon('aviso', a.nombre, `Le falta el arma «${w.nombre}».`, a.id); continue }
      if (v.ataques !== w.ataques || v.impactar !== w.impactar || v.dano[0] !== w.dano[0] || v.dano[1] !== w.dano[1]) pon(DEL_MANUAL.has(`${a.id}/${v.id}`) ? 'nota' : 'grave', `${a.nombre}, ${v.nombre}`, `${DEL_MANUAL.has(`${a.id}/${v.id}`) ? 'Manda el manual físico. ' : ''}La app dice ${v.ataques} ataques, ${v.impactar}+, ${v.dano.join('/')}, y el PDF ${w.ataques}, ${w.impactar}+, ${w.dano.join('/')}.`, a.id)
      const r = (q: Arma) => { const { otras: _, ...z } = interpretarReglas(q.reglas); return JSON.stringify(z) }
      if (r(v) !== r(w)) pon('aviso', `${a.nombre}, ${v.nombre}`, `Reglas distintas: «${v.reglas.join(', ') || 'ninguna'}» en la app y «${w.reglas.join(', ') || 'ninguna'}» en el PDF.`, a.id)
    }
  }
  for (const a of e.agentes) if (!pdf.agentes.some((b) => clave(a) === clave(b) || clave(b).endsWith(clave(a)) || clave(a).endsWith(clave(b)))) pon('nota', a.nombre, 'Está en la app, pero no se ha leído en el PDF.', a.id)
  const nombres = (z: { nombre: string }[]) => new Set(z.map((x) => llano(x.nombre)))
  for (const [t, m, n] of [['ardid', e.ardides, pdf.ardides], ['objeto', e.equipo, pdf.equipo]] as const) if (nombres(m).size < nombres(n).size) pon('aviso', t === 'ardid' ? 'Ardides' : 'Equipo propio', `El PDF tiene ${nombres(n).size} y la app ${nombres(m).size}.`)
  return xs.sort((a, b) => ORDEN[a.gravedad] - ORDEN[b.gravedad])
}
