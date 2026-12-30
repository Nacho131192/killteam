/** Crónica de la batalla para guardar o enviar: texto llano y página HTML sin dependencias. */
import misiones from '../data/misiones.json'
import { NIVELES } from '../ia/niveles'
import type { Lado } from '../tipos'
import { agenteDe, marcador, otro, type Partida } from './partida'

export interface Estadistica { lado: Lado; nombre: string; equipo: string; dano: number; bajas: number; disparos: number; combates: number; pulgadas: number; pmGastados: number; mejor: { nombre: string; dano: number } | null; /** Daño hecho por cada agente propio */ autores: Record<string, number> }
/** Todo sale del registro de la batalla: no se guarda nada aparte. */
export function estadisticas(p: Partida): [Estadistica, Estadistica] {
  const una = (l: Lado): Estadistica => {
    const mias = p.registro.filter((r) => r.lado === l), suyas = p.registro.filter((r) => r.lado === otro(l)), por = new Map<string, number>()
    let dano = 0, bajas = 0, autor: string | null = null, blanco = ''
    // El daño se apunta en quien lo sufre; el último disparo o golpe anotado dice quién lo hizo.
    for (const r of p.registro) {
      const d = r.tipo === 'dados' && r.texto.match(/^(.+) dispara a (.+?) con /)
      if (d) { autor = r.lado === l ? d[1] : null; blanco = d[2] }
      if (r.lado !== otro(l) || (r.tipo !== 'dano' && r.tipo !== 'baja')) continue
      const s = r.texto.match(/^(.+) sufre (\d+) \((.+)\) y queda/), c = r.texto.match(/^(.+) cae \((.+), (\d+) de daño\)$/), n = s ? +s[2] : c ? +c[3] : 0, fuente = s?.[3] ?? c?.[2] ?? ''
      if (c) bajas++
      if (fuente === 'sobrecalentamiento') continue
      dano += n
      if (autor && (s?.[1] ?? c?.[1]) === blanco) por.set(autor, (por.get(autor) ?? 0) + n)
    }
    const mejor = [...por].sort((a, b) => b[1] - a[1])[0]
    return {
      lado: l, nombre: p.bandos[l].nombre, equipo: p.equipos[l].nombre, dano, bajas, disparos: mias.filter((r) => r.tipo === 'dados' && / dispara a /.test(r.texto)).length, combates: mias.filter((r) => r.tipo === 'accion' && /: Combatir contra /.test(r.texto)).length,
      pulgadas: mias.reduce((s, r) => s + (r.tipo === 'accion' ? +(r.texto.match(/, (\d+)" \(\d PA\)$/)?.[1] ?? 0) : 0), 0), pmGastados: mias.reduce((s, r) => s + (r.tipo === 'mando' ? +(r.texto.match(/ usa .+ \((\d) PM\)$/)?.[1] ?? 0) : 0), 0),
      autores: Object.fromEntries(por), mejor: mejor && suyas.length ? { nombre: mejor[0], dano: mejor[1] } : null,
    }
  }
  return [una(0), una(1)]
}
/** «Ana, Kasrkin», o solo «Kasrkin» si el bando se llama como su equipo. */
const quien = (p: Partida, l: Lado) => [...new Set([p.bandos[l].nombre, p.equipos[l].nombre])].join(', ')
const OPERACION = { critica: 'Crítica', tactica: 'Táctica', bajas: 'Bajas', primaria: 'Primaria', total: 'Total' } as const
function datos(p: Partida, fecha: Date) {
  const m = [marcador(p, 0), marcador(p, 1)] as const, e = estadisticas(p), fin = p.fase === 'fin', critica = misiones.criticas.find((c) => c.id === p.critica)?.nombre ?? '', mapa = p.mapa === 'azar' ? 'Terreno al azar' : (misiones.mapas.find((x) => x.id === p.mapa)?.nombre ?? '')
  const g = m[0].total === m[1].total ? null : m[0].total > m[1].total ? 0 : 1
  const titular = fin ? (g === null ? `Empate a ${m[0].total} PV` : `Victoria de ${p.bandos[g].nombre}, ${m[g].total} a ${m[1 - g].total}`) : `En curso, punto ${p.punto} de 4: ${m[0].total} a ${m[1].total}`
  const niveles = p.ias?.map((n) => (n ? `IA ${NIVELES[n].nombre}` : 'Persona'))
  // Las tácticas y primarias siguen siendo secretas hasta el final.
  const tactica = (l: Lado) => (fin ? (misiones.tacticas.find((t) => t.id === p.bandos[l].tactica)?.nombre ?? '') : 'Secreta hasta el final')
  return { m, e, fin, titular, critica, mapa, niveles, tactica, fecha: fecha.toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' }), puntos: [...new Set(p.registro.map((r) => r.punto))] }
}
const filas = (d: ReturnType<typeof datos>) => ([['Daño causado', (x) => x.dano], ['Rivales incapacitados', (x) => x.bajas], ['Disparos', (x) => x.disparos], ['Combates', (x) => x.combates], ['Pulgadas recorridas', (x) => x.pulgadas], ['PM gastados', (x) => x.pmGastados], ['Mejor tirador', (x) => (x.mejor ? `${x.mejor.nombre}, ${x.mejor.dano} de daño` : 'Ninguno')]] as [string, (x: Estadistica) => string | number][]).map(([t, f]) => [t, String(f(d.e[0])), String(f(d.e[1]))] as const)

export function resumenTexto(p: Partida, fecha = new Date()): string {
  const d = datos(p, fecha), xs = [p.nombre, d.titular, `${d.fecha}. ${d.critica}, ${d.mapa}.`, '']
  for (const l of [0, 1] as Lado[]) xs.push(`${quien(p, l)}${d.niveles ? ` (${d.niveles[l]})` : ''}`, `  Puntos: ${(Object.keys(OPERACION) as (keyof typeof OPERACION)[]).map((k) => `${OPERACION[k].toLowerCase()} ${d.m[l][k]}`).join(', ')}`, `  Táctica: ${d.tactica(l)}`, `  Comando: ${p.unidades.filter((u) => u.lado === l).map((u) => `${u.nombre} ${u.caida ? 'caído' : `${u.heridas}/${agenteDe(p, u).heridas}`}`).join(', ')}`, '')
  xs.push(...filas(d).map(([t, a, b]) => `${t}: ${a} / ${b}`), '')
  for (const n of d.puntos) xs.push(`Punto de inflexión ${n}`, ...p.registro.filter((r) => r.punto === n).map((r) => `  ${r.lado === null ? '' : `[${p.bandos[r.lado].nombre}] `}${r.texto}`), '')
  return xs.join('\n').trimEnd() + '\n'
}
/** Los nombres los escribe la gente: nada llega al HTML sin escapar. */
export const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export function resumenHTML(p: Partida, colores: [string, string], fecha = new Date()): string {
  const d = datos(p, fecha), h = escapar, th = (l: Lado) => `<th scope="col">${h(p.bandos[l].nombre)}</th>`
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${h(p.nombre)}</title><style>
body{margin:0;background:#17191c;color:#ece4d2;font:17px/1.5 "Segoe UI",system-ui,sans-serif}main{max-width:860px;margin:auto;padding:2.5rem 1.2rem}h1{font:700 2.4rem/1.05 Georgia,serif;margin:0 0 .4rem;color:#f6e8c6}h2{font:700 1.5rem/1.1 Georgia,serif;margin:2.2rem 0 .7rem;color:#f3d387}.t{font-size:1.35rem;margin:0}.d{color:#bdb39e;margin:.2rem 0 0}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:.45rem .6rem;border-bottom:1px solid #3b3f44;text-align:center}th:first-child{text-align:left;font-weight:600}tr.s td{font-size:1.5rem;font-weight:700}ul{margin:.3rem 0;padding-left:1.2rem}li{margin:.1rem 0}s{color:#968d7c}.l0{color:${/^#[\da-f]{3,8}$/i.test(colores[0]) ? colores[0] : '#efe3c4'}}.l1{color:${/^#[\da-f]{3,8}$/i.test(colores[1]) ? colores[1] : '#efe3c4'}}.f{font-weight:700}@media print{body{background:#fff;color:#111}h1,h2,.l0,.l1{color:#111}}</style>
<main><h1>${h(p.nombre)}</h1><p class="t">${h(d.titular)}</p><p class="d">${h(`${d.fecha}. ${d.critica}, ${d.mapa}.`)}</p>
<h2>Puntuación</h2><table><thead><tr><th scope="col">Operación</th>${th(0)}${th(1)}</tr></thead><tbody>${(Object.keys(OPERACION) as (keyof typeof OPERACION)[]).map((k) => `<tr${k === 'total' ? ' class="s"' : ''}><th scope="row">${OPERACION[k]}</th><td>${d.m[0][k]}</td><td>${d.m[1][k]}</td></tr>`).join('')}<tr><th scope="row">Táctica elegida</th><td>${h(d.tactica(0))}</td><td>${h(d.tactica(1))}</td></tr></tbody></table>
<h2>En cifras</h2><table><thead><tr><th scope="col">Dato</th>${th(0)}${th(1)}</tr></thead><tbody>${filas(d).map(([t, a, b]) => `<tr><th scope="row">${t}</th><td>${h(a)}</td><td>${h(b)}</td></tr>`).join('')}</tbody></table>
<h2>Comandos</h2>${([0, 1] as Lado[]).map((l) => `<p class="f l${l}">${h(quien(p, l))}${d.niveles ? ` (${h(d.niveles[l])})` : ''}</p><ul>${p.unidades.filter((u) => u.lado === l).map((u) => `<li>${u.caida ? `<s>${h(u.nombre)}</s>, incapacitado` : `${h(u.nombre)}, ${u.heridas} de ${agenteDe(p, u).heridas} heridas`}</li>`).join('')}</ul>`).join('')}
<h2>Registro</h2>${d.puntos.map((n) => `<details${d.fin ? '' : ' open'}><summary class="f">Punto de inflexión ${n}</summary><ul>${p.registro.filter((r) => r.punto === n).map((r) => `<li class="${r.lado === null ? 'f' : `l${r.lado}`}">${h(r.texto)}</li>`).join('')}</ul></details>`).join('')}</main></html>`
}
